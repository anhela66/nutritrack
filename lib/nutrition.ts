export type Nutrients = { calories: number; protein: number; fat: number; carbs: number };
export type Food = Nutrients & { name: string; grams: number };
export type MealType = "breakfast" | "lunch" | "dinner" | "snack";
export type Meal = { id: string; date: string; type: MealType; foods: Food[]; photo?: string };
export type Profile = {
  sex: "female" | "male"; age: number; height: number; weight: number;
  activity: "low" | "light" | "medium" | "high"; goal: "maintain" | "gain" | "recomposition" | "lose";
  build: string;
};
export const mealLabels: Record<MealType, string> = { breakfast: "Завтрак", lunch: "Обед", dinner: "Ужин", snack: "Перекус" };
export const goalLabels: Record<Profile["goal"], string> = { maintain: "поддержание", gain: "набор массы", recomposition: "рекомпозиция", lose: "снижение веса" };
export const empty: Nutrients = { calories: 0, protein: 0, fat: 0, carbs: 0 };
export function total(foods: Nutrients[]): Nutrients {
  return foods.reduce((t, f) => ({calories: t.calories + f.calories, protein: t.protein + f.protein, fat: t.fat + f.fat, carbs: t.carbs + f.carbs}), {...empty});
}
export function localDate(d = new Date()): string {
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
}
export function shiftDate(key: string, delta: number): string {
  const d = new Date(key + "T12:00:00"); d.setDate(d.getDate() + delta); return localDate(d);
}
export function validProfile(p: Profile): boolean {
  return ["female", "male"].includes(p.sex) && Number.isInteger(p.age) && p.age >= 18 && p.age <= 100 &&
    Number.isFinite(p.height) && p.height >= 120 && p.height <= 230 && Number.isFinite(p.weight) && p.weight >= 40 && p.weight <= 250 &&
    ["low","light","medium","high"].includes(p.activity) && ["maintain","gain","recomposition","lose"].includes(p.goal);
}
// General adult maintenance estimate; goal is recorded, not used to prescribe calorie restriction.
export function estimate(p: Profile): Nutrients | null {
  if (!validProfile(p)) return null;
  const resting = 10*p.weight + 6.25*p.height - 5*p.age + (p.sex === "male" ? 5 : -161);
  const multiplier = {low:1.2,light:1.375,medium:1.55,high:1.725}[p.activity];
  const calories = Math.round(resting * multiplier / 50) * 50;
  if (calories < 1600 || calories > 4500) return null;
  return {calories, protein:Math.round(calories*.20/4), fat:Math.round(calories*.30/9), carbs:Math.round(calories*.50/4)};
}
export function validFood(f: unknown): f is Food {
  if (!f || typeof f !== "object") return false;
  const v = f as Food;
  return typeof v.name === "string" && v.name.trim().length > 0 && v.name.length <= 160 &&
    [v.grams,v.calories,v.protein,v.fat,v.carbs].every(n => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 20000) && v.grams > 0;
}
