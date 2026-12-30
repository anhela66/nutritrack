import "server-only";

type Content = { type: "input_text"; text: string } | { type: "input_image"; image_url: string; detail: "auto" };
export class APIError extends Error { constructor(public status: number, message: string) { super(message); } }

export async function structured(name: string, instructions: string, content: Content[], schema: object): Promise<unknown> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new APIError(503, "AI ещё не подключён. Можно добавить блюдо вручную.");
  let result: Response;
  try {
    result = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        instructions, input: [{role:"user", content}], store: false, max_output_tokens: 1800,
        text: {format:{type:"json_schema", name, strict:true, schema}}
      }),
      signal: AbortSignal.timeout(45000),
    });
  } catch {
    throw new APIError(502, "Не удалось связаться с AI. Повторите позже или добавьте данные вручную.");
  }
  if (!result.ok) throw new APIError(502, "AI временно недоступен. Проверьте конфигурацию сервера и повторите.");
  const data = await result.json();
  if (data.status !== "completed") throw new APIError(502, "AI не завершил анализ. Попробуйте ещё раз.");
  const output = (data.output as {content?: {type:string;text?:string}[]}[] | undefined)?.flatMap(x => x.content ?? []).find(c => c.type === "output_text")?.text;
  if (!output) throw new APIError(422, "Не удалось получить подходящий результат. Введите данные вручную.");
  try { return JSON.parse(output); } catch { throw new APIError(502, "Не удалось прочитать результат AI."); }
}
