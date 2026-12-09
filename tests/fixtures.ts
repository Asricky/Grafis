import { newBrief, newUnit, textDoc, type Brief } from "../lib/domain";
export function sevenSlide(now = new Date()): Brief {
  const b = newBrief();
  b.title = "Cerita Relawan — Kampanye Literasi";
  b.request_type_code = "feeds";
  b.channel_code = "ig_genbi_telu";
  b.content_kind_code = "content";
  b.is_ads = false;
  b.requested_due_at = new Date(+now + 4 * 86400000).toISOString();
  b.upload_at = new Date(+now + 7 * 86400000).toISOString();
  b.units = Array.from({ length: 7 }, (_, i) => ({
    ...newUnit(),
    title: [
      "Cover",
      "Konteks",
      "Cerita pertama",
      "Proses",
      "Dampak",
      "Ajakan",
      "Penutup",
    ][i],
    copy_doc:
      i === 2
        ? {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [
                  {
                    type: "text",
                    text: "Belajar bersama, tumbuh bersama 🌱",
                    marks: [{ type: "bold" }],
                  },
                ],
              },
              {
                type: "bulletList",
                content: [
                  {
                    type: "listItem",
                    content: [
                      {
                        type: "paragraph",
                        content: [{ type: "text", text: "Baca dan berbagi" }],
                      },
                    ],
                  },
                  {
                    type: "listItem",
                    content: [
                      {
                        type: "paragraph",
                        content: [{ type: "text", text: "Buat ruang cerita" }],
                      },
                    ],
                  },
                ],
              },
            ],
          }
        : textDoc(
            [
              "Mari mulai cerita baru.",
              "Satu buku membuka banyak kemungkinan.",
              "",
              "Setiap langkah kecil adalah bagian dari perubahan.\nKami menyiapkan kegiatan bersama relawan.",
              "Ruang baca menjadi tempat bertukar ide.",
              "Bawa semangat kolaborasi ke kegiatan berikutnya!",
              "Terima kasih sudah berbagi cerita. #GenBI",
            ][i],
          ),
    notes_doc: textDoc(
      "Gunakan hierarki yang jelas dan ruang kosong yang cukup.",
    ),
    references:
      i === 1 || i === 4
        ? [
            {
              id: crypto.randomUUID(),
              label: "Contoh layout",
              external_url: "https://example.com/layout",
              asset_id: null,
            },
            {
              id: crypto.randomUUID(),
              label: "Panduan kontras",
              external_url: "https://example.com/contrast",
              asset_id: null,
            },
          ]
        : [],
  }));
  b.global_guidelines_doc = textDoc(
    "Gunakan wordmark sementara GRAFIS. Hindari foto personal pada data uji.",
  );
  b.caption_doc = textDoc(
    "Kolaborasi dimulai dari cerita kecil. ✨\n\n#GenBI #Literasi",
  );
  return b;
}
export function physical(): Brief {
  const b = sevenSlide();
  b.title = "Panel informasi kegiatan — sintetis";
  b.request_type_code = "physical";
  b.channel_code = "physical";
  b.content_kind_code = "non_content";
  b.size_text = "60 × 160 cm";
  b.orientation_code = "portrait";
  b.upload_at = null;
  b.units = [
    {
      ...newUnit(),
      no_copywriting: true,
      notes_doc: textDoc(
        "Layout panel informasi dengan area judul dan jadwal.",
      ),
    },
  ];
  return b;
}
export function reels(): Brief {
  const b = sevenSlide();
  b.request_type_code = "reels";
  b.title = "Video cerita relawan — sintetis";
  b.units = b.units.slice(0, 3);
  return b;
}
