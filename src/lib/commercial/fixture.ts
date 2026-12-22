import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import type { ApiCase, WebCase } from "./definitions";

const inventory = [
  { id: "mug", name: "Travel Mug", price: 24, stock: 8 },
  { id: "bag", name: "Canvas Bag", price: 32, stock: 12 },
];
const totals = (quantity: number) => inventory[0].price * quantity;

const storefront = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Demo Commerce</title><style>
body{font:16px system-ui;max-width:720px;margin:36px auto;padding:16px;background:#f3f6fc;color:#15213a}
main{background:white;padding:24px;border-radius:18px}
button,input{padding:9px;margin:4px;border:1px solid #8896a9;border-radius:6px}button{cursor:pointer;color:#fff;background:#303c84}
</style><main><h1>Demo Commerce</h1><p>Synthetic QA storefront</p>
<form id="login"><label>Email <input name="email" type="email"></label><button>Sign in</button></form>
<form id="search"><label>Search products <input name="q"></label><button>Search</button></form>
<section id="products" aria-label="Products"></section><h2 id="details">Product details</h2>
<button id="add">Add Travel Mug</button><button id="cart">Show cart</button><button id="checkout">Review checkout</button>
<button id="order">Place demo order</button><button id="payment">Simulate payment</button>
<button id="history">Order history</button><button id="refund">Simulate refund</button>
<output role="status"></output></main>
<script>
let order, token;
const output = document.querySelector('output');
async function api(path, method='GET', body) {
  const response = await fetch('/api'+path, {method,headers:{'Content-Type':'application/json',...(token?{'Authorization':'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data;
}
const show = message => output.textContent=message;
const action = (id, fn) => document.getElementById(id).addEventListener('click',async()=>{try{await fn()}catch(err){show(err.message)}});
async function products(q='') {
  const rows=await api('/products?q='+encodeURIComponent(q));
  const list=document.getElementById('products');
  list.replaceChildren(...rows.map(p=>{
    const button=document.createElement('button');
    button.textContent=p.name;
    button.onclick=async()=>{const product=await api('/products/'+p.id);document.getElementById('details').textContent=product.name+' — $'+product.price;show(product.stock+' in stock')};
    return button;
  }));
}
document.querySelector('#login').onsubmit=async event=>{event.preventDefault();try{const result=await api('/login','POST',{email:new FormData(event.target).get('email')});token=result.token;show('Signed in')}catch(err){show(err.message)}};
document.querySelector('#search').onsubmit=event=>{event.preventDefault();products(new FormData(event.target).get('q'))};
action('add',async()=>{await api('/cart','POST',{quantity:1});show('Travel Mug added')});
action('cart',async()=>{const cart=await api('/cart');show(cart.quantity+' item(s) in cart')});
action('checkout',async()=>{const cart=await api('/checkout');show('Checkout total $'+cart.total)});
action('order',async()=>{order=await api('/orders','POST',{});show('Order created')});
action('payment',async()=>{order=await api('/orders/'+order.id+'/payment','POST',{});show('Payment simulated')});
action('history',async()=>{const orders=await api('/orders');show(orders.length+' order(s) in history')});
action('refund',async()=>{order=await api('/orders/'+order.id+'/refund','POST',{});show('Refund simulated')});
products();
</script></html>`;

async function bodyFor(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16384) throw new Error("Fixture request is too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

export async function startFixture(defect: boolean) {
  const token = randomUUID();
  const orders: { id: string; status: string; total: number }[] = [];
  let quantity = 0;
  async function handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url || "/", "http://localhost");
    const send = (status: number, payload: unknown) => {
      res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(JSON.stringify(payload));
    };
    const method = req.method;
    const path = url.pathname;
    if (path === "/" && method === "GET") {
      res.writeHead(200, { "content-type":"text/html; charset=utf-8" });
      return res.end(storefront);
    }
    if (path === "/api/login" && method === "POST") {
      const body = await bodyFor(req);
      return body.email === "shopper@example.invalid" ? send(200,{ token }) : send(401,{ error:"Invalid demo account" });
    }
    if (path === "/api/products" && method === "GET") {
      if (url.searchParams.get("slow") === "true") await new Promise((resolve) => setTimeout(resolve,1000));
      return send(200, inventory.filter((product) => product.name.toLowerCase().includes((url.searchParams.get("q") || "").toLowerCase())));
    }
    if (path.startsWith("/api/products/") && method === "GET") {
      const product = inventory.find((item) => path.endsWith("/" + item.id));
      return product ? send(200,{ ...product, stock: defect && product.id === "mug" ? -1 : product.stock }) : send(404,{ error:"Product not found" });
    }
    if (req.headers.authorization !== `Bearer ${token}`) return send(401,{ error:"Sign in first" });
    if (path === "/api/account" && method === "GET") return send(200,{ displayName:"Demo Shopper" });
    if (path === "/api/cart" && method === "POST") {
      const body = await bodyFor(req);
      if (!Number.isInteger(body.quantity) || body.quantity < 1 || body.quantity > 8) return send(422,{ error:"Quantity must be 1–8" });
      quantity = body.quantity;
      return send(200,{ quantity });
    }
    if (path === "/api/cart" && method === "GET") return send(200,{ quantity });
    if (path === "/api/checkout" && method === "GET") return quantity ? send(200,{ total: totals(quantity) }) : send(409,{ error:"Cart is empty" });
    if (path === "/api/orders" && method === "POST") {
      if (!quantity) return send(409,{ error:"Cart is empty" });
      const order = { id: randomUUID(), status: "created", total: totals(quantity) };
      orders.push(order);
      quantity = 0;
      return send(201, order);
    }
    if (path === "/api/orders" && method === "GET") return send(200, orders);
    const match = path.match(/^\/api\/orders\/(.+)\/(payment|refund)$/);
    if (match && method === "POST") {
      const order = orders.find((item) => item.id === match[1]);
      if (!order) return send(404,{ error:"Order not found" });
      const payment = match[2] === "payment";
      if (order.status !== (payment ? "created" : "paid")) return send(409,{ error:"Invalid order transition" });
      order.status = payment ? "paid" : "refunded";
      return send(200,order);
    }
    return send(404,{ error:"Unknown fixture operation" });
  }
  const server = createServer((req,res) => void handle(req,res).catch(() => {
    if (!res.headersSent) res.writeHead(400, { "content-type": "application/json" });
    res.end('{"error":"Invalid fixture request"}');
  }));
  await new Promise<void>((resolve,reject) => {
    server.once("error",reject);
    server.listen(0,"127.0.0.1",resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Fixture could not start.");
  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: () => { server.closeAllConnections(); server.close(); },
  };
}

const status = (value: number) => ({ kind: "status" as const, value });
const equals = (field: string, value: string | number) => ({ kind: "equals" as const, field, value });
function api(id: string, name: string, path: string, assertions: ApiCase["assertions"], extra: Partial<ApiCase> = {}): ApiCase {
  return { id, name, path, assertions, kind: "api", method: "GET", approved: true, ...extra };
}
const bearer = { auth: {type:"bearer",token:"{{var:token}}"} } as const;

export const demoApi: ApiCase[] = [
  api("api-invalid-login", "Reject unknown demo account", "/login",[status(401)], { method:"POST", body:{email:"unknown@example.invalid"} }),
  api("api-no-session", "Require sign-in for account details", "/account",[status(401)]),
  api("api-login", "Sign in as the synthetic shopper", "/login",[status(200), {kind:"type",field:"token",value:"string"}], { method:"POST", body:{email:"shopper@example.invalid"}, extract:{token:"token"} }),
  api("api-account","Return the signed-in shopper","/account",[status(200),equals("displayName","Demo Shopper")],bearer),
  api("api-products","Return the product catalog","/products",[status(200),{kind:"type",field:"$",value:"array"}]),
  api("api-search","Filter products by search text","/products?q=canvas",[status(200),equals("0.id","bag")]),
  api("api-unknown","Return 404 for an unknown product","/products/missing",[status(404)]),
  api("api-stock","Inventory cannot be negative","/products/mug",[status(200),{kind:"rule",field:"stock",operator:"gte",value:0}]),
  api("api-quantity","Reject zero quantity","/cart",[status(422)],{...bearer,method:"POST",body:{quantity:0}}),
  api("api-cart","Add two mugs to the cart","/cart",[status(200),equals("quantity",2)],{...bearer,method:"POST",body:{quantity:2}}),
  api("api-checkout","Calculate checkout total","/checkout",[status(200),equals("total",48)],bearer),
  api("api-order","Create demo order","/orders",[status(201),equals("status","created")],{...bearer,method:"POST",body:{},extract:{order:"id"}}),
  api("api-payment","Simulate order payment","/orders/{{var:order}}/payment",[status(200),equals("status","paid")],{...bearer,method:"POST",body:{}}),
  api("api-duplicate","Reject duplicate payment transition","/orders/{{var:order}}/payment",[status(409)],{...bearer,method:"POST",body:{}}),
  api("api-history","Show the paid order in history","/orders",[status(200),equals("0.status","paid")],bearer),
  api("api-refund","Simulate refund","/orders/{{var:order}}/refund",[status(200),equals("status","refunded")],{...bearer,method:"POST",body:{}}),
];

const webScenarios: [Extract<WebCase,{scenario:string}>["scenario"], string][] = [
  ["login","Sign in as the demo shopper"],["search","Find a product"],["details","Open a product detail"],
  ["cart","Add and inspect cart item"],["checkout","Review checkout total"],["order","Create an order"],
  ["payment","Simulate a payment"],["history","View order history"],["refund","Simulate a refund"],
  ["availability","Show valid stock availability"],
];
export const demoWeb: WebCase[] = webScenarios.map(([scenario,name]) => ({ id: "web-" + scenario, kind:"web", scenario, name, approved:true }));
