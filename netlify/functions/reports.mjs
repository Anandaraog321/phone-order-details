
import { getStore } from "@netlify/blobs";

const store = getStore("phone-order-device-reports");

const json = (data, status = 200) => Response.json(data, {
  status,
  headers: { "Cache-Control": "no-store" }
});

export default async (req) => {
  try {
    if (req.method === "GET") {
      const id = new URL(req.url).searchParams.get("id");

      if (id) {
        const report = await store.get(`reports/${id}`, {
          type: "json",
          consistency: "strong"
        });

        return report
          ? json(report)
          : json({ error: "Report not found." }, 404);
      }

      const { blobs } = await store.list({ prefix: "history/" });

      const history = await Promise.all(
        blobs.map(({ key }) =>
          store.get(key, { type: "json", consistency: "strong" })
        )
      );

      history.sort((a, b) =>
        b.generatedAt.localeCompare(a.generatedAt)
      );

      return json(history);
    }

    if (req.method === "POST") {

      // Upload password verification removed.
      // Anyone who can access this endpoint can upload reports.

      const report = await req.json();

      if (!report?.id || !report?.generatedAt || !Array.isArray(report.rows)) {
        return json({ error: "Invalid report payload." }, 400);
      }

      const summary = {
        id: report.id,
        generatedAt: report.generatedAt,
        sourceFiles: report.sourceFiles,
        totalQty: report.totalQty,
        totalValue: report.totalValue,
        dealerCount: report.dealerCount,
        skuCount: report.skuCount,
        rowCount: report.rows.length
      };

      await store.setJSON(`reports/${report.id}`, report);
      await store.setJSON(`history/${report.id}`, summary);

      return json({ ok: true, id: report.id }, 201);
    }

    return json({ error: "Method not allowed." }, 405);

  } catch (error) {
    console.error(error);
    return json({ error: "Cloud storage operation failed." }, 500);
  }
};
