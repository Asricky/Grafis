# Integrations

Supabase Auth/PostgreSQL/private Storage are the application runtime. Local services run in Docker; browser and server use the publishable key and user's session. Only account invitation/bootstrap/seed use a server credential. Authorization comes from an active verified `profiles` row, never editable user metadata.

## Google Drive: manual restricted links

Runtime mode is **manual**. Register a syntactically valid HTTPS Drive file/folder link for each output or upload a private image/PDF. External links are opened explicitly; the server does not fetch them. Link format alone never verifies access, ownership or content. Synthetic Drive URLs in tests are visibly fixture data, are not live files and do not establish provider verification.

Whole-version acceptance commits independently of archiving. One durable `integration_jobs` row is created with a unique `final:<accepted-version-id>` key. PIC or super admin archives the exact accepted output, checks restricted access with the intended requester, then records link and explicit manual confirmation. The UI calls this **manual confirmation**, not API verification. No automatic worker, retries, provider folders or Google connection are claimed. A repeated confirmation updates the same job; no duplicate archive job/folder is invented.

Suggested organization hierarchy: `GRAFIS/YYYY/MM/GRF-code/{01_Brief_References,02_Working_Files,03_Review/Vxx,04_Final}`. Keep parent/working folders DCM-only. Do not grant requester access to a parent that contains private drafts. Never use public sharing as fallback. External reference links remain references, without unauthorized copying.

`lib/integrations/drive.ts` defines the adapter contract and an honest manual provider. Automated Shared Drive/OAuth implementations remain blocked on approved credentials, root ownership and permission policy. Service accounts cannot own files in personal My Drive; sharing a My Drive folder is insufficient. Configure organization-owned Shared Drive rights or organization OAuth offline consent with narrow scopes, server-side encrypted refresh tokens, provider IDs and an idempotent worker before enabling automation. Live permission/quota/retry/provider failure tests remain required.

## Files

`grafis-private` is not public. SQL generates immutable request/asset paths. Authenticated uploads cannot overwrite/delete. The application checks image/PDF magic bytes, MIME and size (images 10 MiB, PDF 25 MiB); only the server's narrow finalize RPC can certify uploaded bytes after successful upload, checking actor and Storage metadata. Client-only staging cannot create a ready/reviewable file. The server credential is required for this narrow finalize operation as well as invitations; it never reaches the browser. Signed previews last 60 seconds and are minted only after an authorized asset read; PDF is served as download. HTML/SVG and arbitrary iframes are unsupported. Requester cannot read working/staged review assets, another request's files, or unsent clarification attachments.

## Reporting

Super-admin CSV export uses authorized submitted records, excludes internal notes/copy/reference links, and escapes formula-leading cells. Times are exported explicitly as UTC. Google Sheets one-way reporting and legacy import remain P1, with no navigation controls or fake connected state. No database/reporting dual-master synchronization.
