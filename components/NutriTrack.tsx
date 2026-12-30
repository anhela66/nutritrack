"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Apple, ArrowLeft, Bell, BicepsFlexed, CalendarDays, Camera, ChartNoAxesColumn, ChevronLeft, ChevronRight, CirclePlus, Droplet, House, Leaf, LoaderCircle, Plus, Send, Sparkles, Target, Trash2, UserRound, Utensils, Wheat, X } from "lucide-react";
import { empty, estimate, goalLabels, localDate, mealLabels, shiftDate, total, validFood, validProfile, type Food, type Meal, type MealType, type Nutrients, type Profile } from "@/lib/nutrition";

const STORAGE = "nutritrack.v1";
const initialProfile: Profile = {sex:"female",age:0,height:0,weight:0,activity:"light",goal:"maintain",build:""};
const blankFood = (): Food => ({name:"",grams:0,...empty});
type Screen = "home" | "progress" | "profile";
type Edit = {id?:string; date:string; type:MealType; foods:Food[]; photo?:string; note?:string};
type Idea = {name:string;reason:string};
const fmt = (n: number) => Math.round(n).toLocaleString("ru-RU");
const fraction = (n: number, d: number) => d > 0 ? Math.min(1,Math.max(0,n/d)) : 0;
const mealOrder: MealType[] = ["breakfast","lunch","snack","dinner"];

function dateLabel(date:string, today:string) {
  if (!date) return "Сегодня";
  const label = new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"short"}).format(new Date(date+"T12:00:00"));
  return date === today ? "Сегодня, "+label : label;
}
async function requestJSON(url:string, body:object) {
  const res = await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Действие не выполнено.");
  return data;
}
function readImage(file:File,max:number): Promise<string> {
  return new Promise((resolve,reject)=>{
    const image=new Image(), url=URL.createObjectURL(file);
    image.onload=()=>{
      try {
        const scale=Math.min(1,max/Math.max(image.width,image.height));
        const canvas=document.createElement("canvas");
        canvas.width=Math.max(1,Math.round(image.width*scale)); canvas.height=Math.max(1,Math.round(image.height*scale));
        const ctx=canvas.getContext("2d"); if(!ctx) throw new Error("Не удалось обработать фото.");
        ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
        resolve(canvas.toDataURL("image/jpeg",.85));
      } catch(e){reject(e);} finally{URL.revokeObjectURL(url);}
    };
    image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Не удалось открыть фото."));};
    image.src=url;
  });
}
function MealEditor({edit,onChange,onSave,onDelete,onClose}:{edit:Edit;onChange:(e:Edit)=>void;onSave:()=>void;onDelete:()=>void;onClose:()=>void}) {
  const sum=total(edit.foods);
  const fields: {key:"grams"|"calories"|"protein"|"fat"|"carbs";label:string}[]=[{key:"grams",label:"Вес, г"},{key:"calories",label:"Ккал"},{key:"protein",label:"Белки, г"},{key:"fat",label:"Жиры, г"},{key:"carbs",label:"Углеводы, г"}];
  return <div className="overlay" onClick={onClose}><section className="sheet" role="dialog" aria-modal="true" aria-label="Блюдо" onClick={e=>e.stopPropagation()}>
    <div className="sheet-head"><h2>{edit.id?"Редактировать приём пищи":"Добавить приём пищи"}</h2><button className="icon-btn" onClick={onClose} aria-label="Закрыть"><X/></button></div>
    {edit.note && <p className="notice">{edit.note} Данные приблизительные — проверьте порции и состав.</p>}
    <form onSubmit={e=>{e.preventDefault();onSave();}}>
      <label className="field">Приём пищи<select value={edit.type} onChange={e=>onChange({...edit,type:e.target.value as MealType})}>{mealOrder.map(t=><option key={t} value={t}>{mealLabels[t]}</option>)}</select></label>
      {edit.foods.map((food,i)=><div className="food-editor" key={i}>
        <div className="flex items-center gap-2"><label className="field grow">Продукт<input required maxLength={160} value={food.name} placeholder="Название продукта" onChange={e=>onChange({...edit,foods:edit.foods.map((f,j)=>j===i?{...f,name:e.target.value}:f)})}/></label>
        {edit.foods.length>1&&<button type="button" className="icon-btn danger" aria-label="Удалить продукт" onClick={()=>onChange({...edit,foods:edit.foods.filter((_,j)=>j!==i)})}><Trash2 size={18}/></button>}</div>
        <div className="nutrient-fields">{fields.map(f=><label className="field" key={f.key}>{f.label}<input required type="number" step="0.1" min={f.key==="grams"?0.1:0} max={20000} value={food[f.key] || (f.key==="grams"?"":0)} onChange={e=>onChange({...edit,foods:edit.foods.map((v,j)=>j===i?{...v,[f.key]:Number(e.target.value)}:v)})}/></label>)}</div>
      </div>)}
      <button type="button" className="secondary-btn w-full" disabled={edit.foods.length>=20} onClick={()=>onChange({...edit,foods:[...edit.foods,blankFood()]})}><Plus size={18}/> Добавить продукт</button>
      <div className="summary-line"><strong>Всего: {fmt(sum.calories)} ккал</strong><span>Б {fmt(sum.protein)} · Ж {fmt(sum.fat)} · У {fmt(sum.carbs)} г</span></div>
      <button className="primary-btn w-full" disabled={!edit.foods.every(validFood)}>Сохранить</button>
      {edit.id&&<button type="button" className="delete-btn" onClick={onDelete}><Trash2 size={17}/> Удалить приём пищи</button>}
    </form>
  </section></div>;
}

export default function NutriTrack() {
  const [ready,setReady]=useState(false),[profile,setProfile]=useState<Profile|null>(null),[draft,setDraft]=useState(initialProfile),[meals,setMeals]=useState<Meal[]>([]);
  const [screen,setScreen]=useState<Screen>("home"),[today,setToday]=useState(""),[date,setDate]=useState("");
  const [description,setDescription]=useState(""),[edit,setEdit]=useState<Edit|null>(null),[processing,setProcessing]=useState(false);
  const [photo,setPhoto]=useState<{image:string;thumb:string}|null>(null),[photoText,setPhotoText]=useState("");
  const [ideas,setIdeas]=useState<Idea[]>([]),[loadingIdeas,setLoadingIdeas]=useState(false),[notice,setNotice]=useState(""),[info,setInfo]=useState(false);
  const fileRef=useRef<HTMLInputElement>(null), inputRef=useRef<HTMLInputElement>(null);
  const recommendationVersion=useRef(0);
  const clearIdeas=()=>{recommendationVersion.current++;setIdeas([]);};
  useEffect(()=>{
    try {
      const raw=localStorage.getItem(STORAGE);
      if(raw) {
        const state=JSON.parse(raw);
        if(state.profile && validProfile(state.profile)){setProfile(state.profile);setDraft(state.profile);}
        if(Array.isArray(state.meals))setMeals(state.meals.filter((m:Meal)=>m && typeof m.id==="string" && /^\d{4}-\d{2}-\d{2}$/.test(m.date) && mealOrder.includes(m.type) && Array.isArray(m.foods) && m.foods.length && m.foods.every(validFood)));
      }
    } catch {setNotice("Не удалось прочитать сохранённые данные.");}
    const now=localDate();setToday(now);setDate(now);setReady(true);
    const interval=window.setInterval(()=>{const t=localDate();setToday(previous=>{if(previous!==t)setDate(d=>d===previous?t:d);return t;});},60000);
    return ()=>window.clearInterval(interval);
  },[]);
  useEffect(()=>{if(ready)try{localStorage.setItem(STORAGE,JSON.stringify({profile,meals}));}catch{setNotice("Хранилище браузера недоступно. Изменения могут не сохраниться.");}},[ready,profile,meals]);
  const target=profile?estimate(profile):null;
  const dayMeals=meals.filter(m=>m.date===date);
  const consumed=total(dayMeals.flatMap(m=>m.foods));
  const remaining=target?Math.max(0,target.calories-consumed.calories):0;
  const ratio=fraction(consumed.calories,target?.calories??0);
  const setDay=(day:string)=>{setDate(day);clearIdeas();setNotice("");};
  const go=(next:Screen)=>{if(next==="profile")setDraft(profile??initialProfile);setScreen(next);setNotice("");};
  const openManual=()=>{setNotice("");setEdit({date:date||localDate(),type:"breakfast",foods:[blankFood()]});};
  async function analyze(text:string, img?:{image:string;thumb:string}) {
    if(processing || (!text.trim()&&!img))return;setProcessing(true);setNotice("");
    const mealDate=date||localDate();
    try {
      const result=await requestJSON("/api/analyze",{description:text,image:img?.image});
      setEdit({date:mealDate,type:"breakfast",foods:result.foods,note:result.note,photo:img?.thumb});
      setDescription("");setPhoto(null);setPhotoText("");
    } catch(e){setNotice(e instanceof Error?e.message:"Не удалось проанализировать блюдо.");}
    finally{setProcessing(false);}
  }
  async function chooseFile(file?:File) {
    if(!file)return;setNotice("");
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>10*1024*1024){setNotice("Выберите JPEG, PNG или WebP до 10 МБ.");return;}
    try {const [image,thumb]=await Promise.all([readImage(file,1200),readImage(file,160)]);setPhoto({image,thumb});setPhotoText("");}
    catch(e){setNotice(e instanceof Error?e.message:"Не удалось открыть фото.");}
  }
  function saveEdit() {
    if(!edit||!edit.foods.length||!edit.foods.every(validFood))return;
    const item:Meal={id:edit.id??crypto.randomUUID(),date:edit.date,type:edit.type,foods:edit.foods.map(f=>({...f,name:f.name.trim()})),photo:edit.photo};
    setMeals(list=>edit.id?list.map(m=>m.id===edit.id?item:m):[...list,item]);setDate(edit.date);setEdit(null);setScreen("home");clearIdeas();
  }
  async function recommend() {
    if(!target||loadingIdeas)return;setLoadingIdeas(true);setNotice("");const version=++recommendationVersion.current;
    try{const r=await requestJSON("/api/recommend",{consumed,target});if(version===recommendationVersion.current)setIdeas(r.ideas);}
    catch(e){setNotice(e instanceof Error?e.message:"Идеи недоступны.");}finally{setLoadingIdeas(false);}
  }
  function saveProfile(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(!validProfile(draft)){setNotice("Проверьте данные. Расчёт доступен взрослым с 18 лет.");return;}
    if(!estimate(draft)){setNotice("Для этих данных автоматический ориентир недоступен. Обсудите потребности со специалистом.");return;}
    setProfile({...draft});clearIdeas();go("home");
  }

  return <main className="app-shell">
    <header className="brand-header">
      <div className="brand-mark"><Leaf size={29} strokeWidth={2.6}/></div>
      <div className="brand-text"><h1>AI NutriTrack</h1><p>Умный контроль питания</p></div>
      <button className="icon-btn header-bell" aria-label="Информация" onClick={()=>setInfo(true)}><Bell size={25}/></button>
    </header>
    {screen==="home"&&<>
      <section className="date-nav card"><button className="icon-btn" onClick={()=>setDay(shiftDate(date||localDate(),-1))} aria-label="Предыдущий день"><ChevronLeft/></button><strong><CalendarDays size={18}/>{dateLabel(date,today)}</strong><button className="icon-btn" disabled={!date||date>=today} onClick={()=>setDay(shiftDate(date,1))} aria-label="Следующий день"><ChevronRight/></button></section>
      <section className="balance card" aria-label="Дневной баланс">
        <div className="ring"><svg viewBox="0 0 124 124" aria-hidden="true"><circle cx="62" cy="62" r="52" stroke="#e6ebeb" strokeWidth="9" fill="none"/><circle cx="62" cy="62" r="52" stroke="#2ac047" strokeWidth="9" fill="none" strokeLinecap="round" strokeDasharray={Math.PI*104} strokeDashoffset={Math.PI*104*(1-ratio)} transform="rotate(-90 62 62)"/></svg>
          <div className="ring-text"><b>{fmt(consumed.calories)}</b><strong>ккал</strong><span>{target?"из "+fmt(target.calories):"сегодня"}</span></div>
        </div>
        <div className="balance-copy"><span>Осталось на день</span><strong className="remaining">{target?fmt(remaining)+" ккал":"— ккал"}</strong>
          {profile?<span className="goal-chip"><Target size={17}/> Цель: {goalLabels[profile.goal]}</span>:<button className="goal-chip" onClick={()=>go("profile")}><Target size={17}/> Настроить профиль</button>}
        </div>
      </section>
      <section className="macros" aria-label="КБЖУ">
        {([{key:"protein",label:"Белки",Icon:BicepsFlexed,color:"#318aee"},{key:"fat",label:"Жиры",Icon:Droplet,color:"#f3b91e"},{key:"carbs",label:"Углеводы",Icon:Wheat,color:"#9061d8"}] as const).map(({key,label,Icon,color})=><div key={key} className="macro card"><div className="macro-title"><Icon size={20} color={color}/><strong>{label}</strong></div><p>{fmt(consumed[key])} / {target?fmt(target[key]):"—"} г</p><div className="track"><div style={{width:100*fraction(consumed[key],target?.[key]??0)+"%",background:color}}/></div></div>)}
      </section>
      <section className="meals-section">
        <div className="section-title"><h2>Приёмы пищи</h2><strong>{fmt(consumed.calories)} ккал</strong></div>
        {!dayMeals.length&&<div className="empty-meals card"><Utensils size={29}/><div><strong>Пока нет записей</strong><p>Добавьте первое блюдо за этот день.</p></div></div>}
        {dayMeals.map(meal=><button key={meal.id} className="meal card" onClick={()=>setEdit({...meal,foods:meal.foods.map(f=>({...f}))})}>
          {meal.photo?<img alt="" className="meal-image" src={meal.photo}/>:<span className="meal-image meal-placeholder"><Utensils size={22}/></span>}
          <span className="meal-description"><strong>{mealLabels[meal.type]}</strong><span>{meal.foods.map(f=>f.name).join(", ")}</span></span>
          <strong className="meal-calories">{fmt(total(meal.foods).calories)} ккал</strong><ChevronRight size={18} className="meal-arrow"/>
        </button>)}
      </section>
      <section className="composer card">
        <form className="prompt-box" onSubmit={e=>{e.preventDefault();void analyze(description);}}><Sparkles color="#26a64e" size={22}/><input ref={inputRef} aria-label="Что ты съел?" placeholder="Что ты съел?" maxLength={2000} value={description} onChange={e=>setDescription(e.target.value)}/><button className="send-btn" aria-label="Анализировать описание" disabled={processing||!description.trim()}>{processing?<LoaderCircle className="spin" size={21}/>:<Send size={21}/>}</button></form>
        <div className="composer-actions"><button className="photo-btn" disabled={processing} onClick={()=>fileRef.current?.click()}><Camera size={23}/> Загрузить фото еды</button><button className="manual-btn" onClick={openManual}><Utensils size={23}/> Добавить вручную</button></div>
        <p className="muted small">AI-анализ отправляет текст или фото в OpenAI.</p><input hidden ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{void chooseFile(e.target.files?.[0]);e.target.value="";}}/>
        {notice&&<p className="notice" role="status">{notice}</p>}
      </section>
      <section className="recommendations">
        <div className="section-title"><h2><Sparkles size={19} color="#24a449"/> AI-рекомендации</h2><button className="text-button" onClick={recommend} disabled={!target||loadingIdeas}>{loadingIdeas?"Загрузка…":"Получить идеи"}</button></div>
        {!target&&<p className="muted small">Заполните профиль, чтобы получить идеи блюд.</p>}
        {ideas.map((idea,i)=><div className="idea card" key={i}><Apple size={23} color="#24a449"/><div><strong>{idea.name}</strong><p>{idea.reason}</p></div></div>)}
      </section>
    </>}
    {screen==="progress"&&<section className="content-panel">
      <h2>Прогресс</h2><p className="muted">Последние 7 дней · записи на этом устройстве</p>
      <div className="card progress-card"><h3>Дневник питания</h3>{Array.from({length:7},(_,i)=>shiftDate(today||localDate(),i-6)).map(d=>{const sum=total(meals.filter(m=>m.date===d).flatMap(m=>m.foods));return <div key={d} className="day-progress"><div><strong>{dateLabel(d,today)}</strong><span>{fmt(sum.calories)} ккал</span></div><div className="track"><div style={{background:"#2bbd4b",width:100*fraction(sum.calories,target?.calories??Math.max(1,sum.calories))+"%"}}/></div></div>;})}</div>
      <button className="secondary-btn w-full" onClick={()=>go("home")}><ArrowLeft size={18}/> Вернуться в дневник</button>
    </section>}
    {screen==="profile"&&<section className="content-panel"><h2>Профиль</h2><p className="muted">Рассчитаем примерный ориентир питания для взрослого.</p>
      <form className="card profile-form" onSubmit={saveProfile}>
        <label className="field">Пол для формулы<select value={draft.sex} onChange={e=>setDraft({...draft,sex:e.target.value as Profile["sex"]})}><option value="female">Женский</option><option value="male">Мужской</option></select></label>
        <div className="profile-row"><label className="field">Возраст<input required min={18} max={100} type="number" placeholder="лет" value={draft.age||""} onChange={e=>setDraft({...draft,age:Number(e.target.value)})}/></label><label className="field">Рост, см<input required min={120} max={230} type="number" value={draft.height||""} placeholder="см" onChange={e=>setDraft({...draft,height:Number(e.target.value)})}/></label><label className="field">Вес, кг<input required min={40} max={250} step=".1" type="number" value={draft.weight||""} placeholder="кг" onChange={e=>setDraft({...draft,weight:Number(e.target.value)})}/></label></div>
        <label className="field">Телосложение (необязательно)<input placeholder="Например, спортивное" maxLength={80} value={draft.build} onChange={e=>setDraft({...draft,build:e.target.value})}/></label>
        <label className="field">Уровень активности<select value={draft.activity} onChange={e=>setDraft({...draft,activity:e.target.value as Profile["activity"]})}><option value="low">Низкий</option><option value="light">Лёгкая активность</option><option value="medium">Умеренный</option><option value="high">Высокий</option></select></label>
        <label className="field">Цель<select value={draft.goal} onChange={e=>setDraft({...draft,goal:e.target.value as Profile["goal"]})}>{Object.entries(goalLabels).map(([v,label])=><option value={v} key={v}>{label[0].toUpperCase()+label.slice(1)}</option>)}</select></label>
        <p className="notice">Ориентир рассчитан для поддержания веса. Цель сохраняется для контекста, без автоматического назначения дефицита или избытка. Не для несовершеннолетних, беременности, медицинских диет и расстройств пищевого поведения.</p>
        {notice&&<p className="notice" role="status">{notice}</p>}
        <button className="primary-btn w-full">Сохранить профиль</button>
      </form>
      <button className="delete-btn" onClick={()=>{if(window.confirm("Удалить профиль и все записи из этого браузера?")){setProfile(null);setDraft(initialProfile);setMeals([]);clearIdeas();go("home");}}}>Удалить локальные данные</button>
    </section>}
    <nav className="bottom-nav" aria-label="Основная навигация">
      <button className={screen==="home"?"active":""} aria-current={screen==="home"?"page":undefined} onClick={()=>go("home")}><House size={25} fill={screen==="home"?"currentColor":"none"}/><span>Главная</span></button>
      <button className={screen==="progress"?"active":""} aria-current={screen==="progress"?"page":undefined} onClick={()=>go("progress")}><ChartNoAxesColumn size={25}/><span>Прогресс</span></button>
      <button onClick={openManual}><CirclePlus size={27}/><span>Добавить</span></button>
      <button className={screen==="profile"?"active":""} aria-current={screen==="profile"?"page":undefined} onClick={()=>go("profile")}><UserRound size={25}/><span>Профиль</span></button>
    </nav>
    {edit&&<MealEditor edit={edit} onChange={setEdit} onSave={saveEdit} onDelete={()=>{setMeals(items=>items.filter(m=>m.id!==edit.id));setEdit(null);clearIdeas();}} onClose={()=>setEdit(null)}/>}
    {photo&&<div className="overlay" onClick={()=>!processing&&setPhoto(null)}><section className="sheet" role="dialog" aria-modal="true" aria-label="Анализ фото" onClick={e=>e.stopPropagation()}><div className="sheet-head"><h2>Анализ фото</h2><button className="icon-btn" onClick={()=>setPhoto(null)} disabled={processing} aria-label="Закрыть"><X/></button></div><img className="photo-preview" src={photo.image} alt="Фото блюда"/><label className="field">Описание (необязательно)<input value={photoText} maxLength={2000} placeholder="Уточните состав или порцию" onChange={e=>setPhotoText(e.target.value)}/></label><p className="notice">Фото и описание будут отправлены в OpenAI для анализа. Используйте фото без личных данных. Граммовка приблизительная.</p>{notice&&<p className="notice" role="status">{notice}</p>}<button className="primary-btn w-full" disabled={processing} onClick={()=>analyze(photoText,photo)}>{processing?<LoaderCircle className="spin" size={20}/>:<Sparkles size={20}/>} Анализировать фото</button></section></div>}
    {info&&<div className="overlay" onClick={()=>setInfo(false)}><section className="sheet" role="dialog" aria-modal="true" aria-label="О приложении" onClick={e=>e.stopPropagation()}><div className="sheet-head"><h2>О NutriTrack</h2><button className="icon-btn" aria-label="Закрыть" onClick={()=>setInfo(false)}><X/></button></div><p className="muted">Пищевые оценки приблизительны и не заменяют помощь специалиста. Ориентиры не являются жёсткими лимитами. Профиль и дневник сохраняются только в вашем браузере. При AI-анализе описание или фото отправляются в OpenAI.</p><button className="primary-btn w-full" onClick={()=>setInfo(false)}>Понятно</button></section></div>}
  </main>;
}
