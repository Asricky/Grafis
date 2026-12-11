import { describe, expect, it } from "vitest";
import { describeLink, isHttpsUrl, normalizePhone, spreadsheetIdFrom, templateCopyUrl, whatsappLink } from "../shared/links";

describe("links", () => {
  it("accepts only plain https URLs", () => {
    expect(isHttpsUrl("https://docs.google.com/document/d/abc")).toBe(true);
    expect(isHttpsUrl("http://example.com")).toBe(false);
    expect(isHttpsUrl("https://user:pass@example.com")).toBe(false);
    expect(isHttpsUrl("javascript:alert(1)")).toBe(false);
  });

  it("labels Google files and builds preview URLs", () => {
    const doc = describeLink("https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp/edit");
    expect(doc).toMatchObject({ kind: "gdoc", embedUrl: "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp/preview" });
    const folder = describeLink("https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp");
    expect(folder.kind).toBe("gdrive_folder");
    expect(describeLink("https://www.canva.com/design/x/edit")).toMatchObject({ kind: "canva", embedUrl: null });
    expect(describeLink("not a url").kind).toBe("web");
  });

  it("reads spreadsheet ids", () => {
    const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";
    expect(spreadsheetIdFrom(`https://docs.google.com/spreadsheets/d/${id}/edit#gid=0`)).toBe(id);
    expect(spreadsheetIdFrom(id)).toBe(id);
    expect(spreadsheetIdFrom("https://example.com")).toBeNull();
  });
});

describe("template links", () => {
  it("opens a Google file as a copy and leaves other links alone", () => {
    expect(templateCopyUrl("https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUv/edit?usp=sharing")).toBe(
      "https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUv/copy",
    );
    expect(templateCopyUrl(" https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOpQrStUv/edit#slide=id.p ")).toBe(
      "https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOpQrStUv/copy",
    );
    expect(templateCopyUrl("https://www.canva.com/design/x/view")).toBe("https://www.canva.com/design/x/view");
  });
});

describe("WhatsApp numbers", () => {
  it("normalises Indonesian mobile numbers", () => {
    expect(normalizePhone("0800 0000 0001")).toBe("6280000000001");
    expect(normalizePhone("+62 800-0000-0001")).toBe("6280000000001");
    expect(normalizePhone("800 0000 0001")).toBe("6280000000001");
    expect(normalizePhone("021 555 000")).toBeNull();
    expect(normalizePhone("")).toBeNull();
  });

  it("builds wa.me links with an encoded message", () => {
    expect(whatsappLink("0800 0000 0001", "Halo, cek request DCM-2612-001")).toBe(
      "https://wa.me/6280000000001?text=Halo%2C%20cek%20request%20DCM-2612-001",
    );
    expect(whatsappLink("12", "x")).toBeNull();
  });
});
