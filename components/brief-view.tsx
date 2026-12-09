import { RichView } from "./rich-text";
import CopyText from "./copy-text";
import type { Brief, Reference, TemplateConfig } from "@/lib/domain";
import { dateLabel, modeLabels, plain } from "@/lib/domain";
function Refs({ refs }: { refs: Reference[] }) {
  return (
    <div className="brief-refs">
      {refs.map((r) => (
        <a
          key={r.id}
          href={r.external_url ?? `/api/assets/${r.asset_id}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {r.label}{" "}
          <span className="muted">
            {r.asset_id
              ? "· file privat"
              : "· akses eksternal belum diverifikasi"}
          </span>
        </a>
      ))}
    </div>
  );
}
export default function BriefView({
  brief,
  config,
  identity,
}: {
  brief: Brief;
  config: TemplateConfig;
  identity: { name: string; email: string; department: string };
}) {
  const sectionPosition = (name: string) =>
    (
      config.sectionOrder ?? ["informasi", "detail", "content", "caption"]
    ).indexOf(name);
  const label = (key: keyof TemplateConfig["options"], value: string) =>
    config.options[key].find((o) => o.value === value)?.label ?? value;
  const mode = modeLabels[config.unitModes[brief.request_type_code] ?? "item"];
  return (
    <div className="brief-view" id="brief">
      <section style={{ order: sectionPosition("informasi") }}>
        <h2>Informasi Konten</h2>
        <dl className="metadata-grid">
          <div>
            <dt>Judul</dt>
            <dd>{brief.title || "—"}</dd>
          </div>
          <div>
            <dt>PIC Requester</dt>
            <dd>{identity.name}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{identity.email}</dd>
          </div>
          <div>
            <dt>Departemen</dt>
            <dd>{identity.department}</dd>
          </div>
        </dl>
      </section>
      <section style={{ order: sectionPosition("detail") }}>
        <h2>Detail Konten</h2>
        {(brief.format_code ||
          brief.work_program_id ||
          brief.external_brief_url) && (
          <dl className="metadata-grid">
            <div>
              <dt>Format</dt>
              <dd>
                {(brief as Brief & { format_label?: string }).format_label ??
                  brief.format_code ??
                  "—"}
              </dd>
            </div>
            <div>
              <dt>Program Kerja</dt>
              <dd>
                {(brief as Brief & { program_name?: string }).program_name ??
                  "Tanpa proker"}
              </dd>
            </div>
            {brief.external_brief_url && (
              <div>
                <dt>Brief eksternal</dt>
                <dd>
                  <a
                    href={brief.external_brief_url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Buka referensi · akses belum diverifikasi
                  </a>
                </dd>
              </div>
            )}
          </dl>
        )}
        <dl className="metadata-grid">
          <div>
            <dt>Request</dt>
            <dd>{label("request_type_code", brief.request_type_code)}</dd>
          </div>
          <div>
            <dt>Channel</dt>
            <dd>{label("channel_code", brief.channel_code)}</dd>
          </div>
          <div>
            <dt>Jenis</dt>
            <dd>{label("content_kind_code", brief.content_kind_code)}</dd>
          </div>
          <div>
            <dt>Ads</dt>
            <dd>{brief.is_ads === null ? "—" : brief.is_ads ? "Yes" : "No"}</dd>
          </div>
          <div>
            <dt>Size / Orientation</dt>
            <dd>
              {brief.size_text || "—"} /{" "}
              {label("orientation_code", brief.orientation_code) || "—"}
            </dd>
          </div>
          <div>
            <dt>Upload Date & Time (WIB)</dt>
            <dd>{dateLabel(brief.upload_at)} WIB</dd>
          </div>
          <div>
            <dt>Deadline pengerjaan (WIB)</dt>
            <dd>{dateLabel(brief.requested_due_at)} WIB</dd>
          </div>
        </dl>
        {brief.other_request_text && <p>{brief.other_request_text}</p>}
      </section>
      <section style={{ order: sectionPosition("content") }}>
        <h2>
          The Content{" "}
          <small>
            {brief.units.length} {mode.toLowerCase()}
          </small>
        </h2>
        {!!config.extensionFields?.length && (
          <dl className="metadata-grid">
            {config.extensionFields.map((f) => (
              <div key={f.key}>
                <dt>{f.label}</dt>
                <dd>{brief.extensions?.[f.key] ?? "—"}</dd>
              </div>
            ))}
          </dl>
        )}
        {(plain(brief.global_guidelines_doc) ||
          brief.references.length > 0) && (
          <div className="guidelines-read">
            <h3>Global Design Guidelines</h3>
            <RichView value={brief.global_guidelines_doc} />
            <Refs refs={brief.references} />
          </div>
        )}
        <div className="unit-table-head">
          <span>{mode}</span>
          <span>Copywriting</span>
          <span>Notes / Referensi</span>
        </div>
        {brief.units.map((u, i) => (
          <article key={u.id} className="unit-row read-row">
            <div>
              <span className="eyebrow">
                {mode} {i + 1}
              </span>
              <h3>{u.title}</h3>
            </div>
            <div>
              {u.no_copywriting ? (
                <span className="muted">Tanpa copywriting</span>
              ) : (
                <>
                  <RichView value={u.copy_doc} />
                  <CopyText text={plain(u.copy_doc)} />
                </>
              )}
            </div>
            <div>
              <RichView value={u.notes_doc} />
              <Refs refs={u.references} />
            </div>
          </article>
        ))}
      </section>
      {!(
        brief.content_kind_code === "non_content" &&
        config.hide_non_content_caption
      ) && (
        <section style={{ order: sectionPosition("caption") }}>
          <h2>Caption</h2>
          {plain(brief.caption_doc) ? (
            <RichView value={brief.caption_doc} />
          ) : (
            <p className="muted">Tidak ada caption.</p>
          )}
        </section>
      )}
    </div>
  );
}
