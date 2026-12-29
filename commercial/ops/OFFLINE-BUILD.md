# Offline-compatible QA.AI build
Next.js builds must not depend on Google Fonts. The layout uses locally available
Inter/JetBrains Mono when installed and falls back to system sans-serif/monospace.
This preserves the yellow/black theme and removes runtime/build-time font downloads.
The standard Dockerfile remains the preferred reproducible image build with npm ci.
On a host with unavailable registry access, verified immutable dependencies from a
prior image with the identical package-lock.json may be reused (record the base
image digest and release SHA). Never substitute dependencies or disable the CI
verification. Run isolated migrations, backup and health verification before cutover.
