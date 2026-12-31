/** One explicitly requested production generation, using the same public practice requirement/provider. */
import {z} from 'zod';import {get} from '../../src/lib/commercial/db';import {getProject} from '../../src/lib/commercial/project';import {enqueueDraft} from '../../src/lib/commercial/ai-draft-jobs';import type {Actor} from '../../src/lib/commercial/auth';
const projectId=z.string().uuid().parse(process.argv[2]);
const job=get<{actor_id:string;source:string;kind:string;skill:string;provider:string}>('SELECT actor_id,source,kind,skill,provider FROM ai_draft_jobs WHERE project_id=? ORDER BY created DESC LIMIT 1',projectId);if(!job||job.provider!=='gemini'||!job.source.includes('the-internet.herokuapp.com')||!job.source.includes('AC-07'))throw Error('Expected the public Gemini login exercise.');
const actor=get<Actor>('SELECT id,email,role FROM users WHERE id=?',job.actor_id)!;getProject(actor,projectId);
const started=performance.now();
const next=enqueueDraft(actor.id,projectId,{source:job.source,kind:job.kind,skill:job.skill},new Headers({'x-ai-provider':'gemini'}));
console.log(JSON.stringify({jobId:next?.id,status:next?.status,enqueueMilliseconds:Math.round(performance.now()-started),cases:next?.result?.cases.length}));
