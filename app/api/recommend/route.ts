import { NextResponse } from "next/server";
import { APIError, structured } from "@/lib/openai";
import type { Nutrients } from "@/lib/nutrition";
const schema = {type:"object",additionalProperties:false,required:["ideas"],properties:{ideas:{type:"array",items:{type:"object",additionalProperties:false,required:["name","reason"],properties:{name:{type:"string"},reason:{type:"string"}}}}}};
function valid(v: unknown): v is Nutrients {
  if (!v || typeof v !== "object") return false;
  const n = v as Nutrients;
  return [n.calories,n.protein,n.fat,n.carbs].every(x => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 10000);
}
export async function POST(request: Request) {
  try {
    const text = await request.text();
    if (text.length > 3000) throw new APIError(413,"Слишком большой запрос.");
    const {consumed,target} = JSON.parse(text);
    if (!valid(consumed) || !valid(target) || target.calories < 1600 || target.calories > 4500) throw new APIError(400,"Сначала заполните профиль.");
    const result = await structured("meal_ideas",
      "Предложи три разнообразных обычных блюда для взрослого, на русском, исходя из приблизительного баланса питательных веществ. Учитывай положительные разницы ориентиров и съеденного, но не стремись точно исчерпать лимит. При превышении ориентиров не советуй пропускать прием пищи, компенсировать, голодать, урезать калории или тренироваться. Не давай строгих граммовок, низкокалорийных планов, медицинских советов или рекомендаций по изменению веса. Уважай голод и насыщение.",[{type:"input_text",text:JSON.stringify({consumed,target})}],schema);
    const r = result as {ideas?:{name:unknown;reason:unknown}[]};
    if (!Array.isArray(r.ideas) || !r.ideas.length || r.ideas.length > 4 || !r.ideas.every(x => x && typeof x.name === "string" && typeof x.reason === "string")) throw new APIError(422,"Не удалось получить идеи.");
    return NextResponse.json({ideas:r.ideas.map(x=>({name:String(x.name).slice(0,100),reason:String(x.reason).slice(0,250)}))});
  } catch (e) {return NextResponse.json({error:e instanceof APIError?e.message:"Некорректный запрос."},{status:e instanceof APIError?e.status:400});}
}
