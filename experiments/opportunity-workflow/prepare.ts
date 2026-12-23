import { capturePublicSource, createSourceVersionFromText } from "../../src/domain/acquisition";
import { FileSourceStore } from "../../src/server/source-store";
import { versions } from "./versions";

const path = process.argv[2];
if (!path) throw new Error("Pass the normalized table file from pdf-table.py");
const pdf = createSourceVersionFromText(
  {
    url: "https://en.westlake.edu.cn/PDF/2026Summer_Research_Internship_Opportunities.pdf",
    title: "Westlake 2026 Summer Research Internship · 完整岗位表（6 页）",
    kind: "public-pdf-table",
  },
  await Bun.file(path).text(),
);
if (pdf.version.id !== versions.complete) throw new Error("Unexpected extracted table version");
const store = new FileSourceStore(process.env.CAMPUS_LUMEN_SOURCE_STORE);
await store.save(pdf);
console.log("Full public position table:", pdf.version.id);

if (!(await store.get(versions.announcement))) {
  const url = "https://ustc.edu.cn/info/1360/26244.htm";
  const other = await capturePublicSource(
    { url, title: "中国科学技术大学 3D 打印创新设计大赛校级公告", kind: "competition" },
    new Set([url]),
  );
  if (other.version.id !== versions.announcement)
    throw new Error("Announcement has changed. Review before replacing the pinned case.");
  await store.save(other);
}
console.log("Public competition announcement:", versions.announcement);
