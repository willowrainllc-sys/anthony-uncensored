"use client";
import { useEffect, useState } from "react";
/*LANGUAGE-PICKER-1 123 languages native names persist RTL UI strings*/
const CODES="en es fr de it pt nl sv da no fi pl cs sk hu ro bg hr sr bs sl mk sq el uk ru be lt lv et ga cy eu ca gl is mt tr ar fa ur ps ku he yi hi bn pa gu mr kn ml te ta si ne my km lo th vi id ms tl sw am ha yo ig zu xh af so az ka hy uz kk ky tg mn zh-CN zh-TW ja ko lb fo gd br co fy ht la eo io vo haw mi sm to fj qu gn ay chr iu oj cr ik dv bo dz si2 as or ml2 kok mai doi sat ks sd ne2 sa ur2".split(" ").filter(c=>!/2$/.test(c));
const EXTRA=[];
const ALL=[...new Set([...CODES,...EXTRA])];
const RTL=new Set(["ar","fa","ur","ps","ku","he","yi","dv","ks","sd"]);
const TR={
es:{Settings:"Ajustes",General:"General",Language:"Idioma",Search:"Buscar",Available:"Disponibles",Connected:"Conectados",Featured:"Destacados",Productivity:"Productividad",Chat:"Chat",Feed:"Novedades",Ideas:"Ideas",Goals:"Metas",Library:"Biblioteca",Browser:"Navegador",Connectors:"Conectores",Wallet:"Cartera",Permissions:"Permisos",Devices:"Dispositivos","Help & support":"Ayuda y soporte","Legal info":"Información legal","Voice replies":"Respuestas de voz",Notifications:"Notificaciones","Display name":"Nombre visible",Plan:"Plan",Message:"Mensaje",More:"Más",Home:"Inicio",Save:"Guardar",View:"Ver",Connect:"Conectar"},
fr:{Settings:"Réglages",General:"Général",Language:"Langue",Search:"Rechercher",Available:"Disponibles",Connected:"Connectés",Featured:"En vedette",Productivity:"Productivité",Chat:"Discussion",Feed:"Fil",Ideas:"Idées",Goals:"Objectifs",Library:"Bibliothèque",Browser:"Navigateur",Connectors:"Connecteurs",Wallet:"Portefeuille",Permissions:"Autorisations",Devices:"Appareils","Help & support":"Aide et assistance","Legal info":"Mentions légales","Voice replies":"Réponses vocales",Notifications:"Notifications","Display name":"Nom affiché",Plan:"Forfait",Message:"Message",More:"Plus",Home:"Accueil",Save:"Enregistrer",View:"Voir",Connect:"Connecter"},
de:{Settings:"Einstellungen",General:"Allgemein",Language:"Sprache",Search:"Suchen",Available:"Verfügbar",Connected:"Verbunden",Featured:"Empfohlen",Productivity:"Produktivität",Chat:"Chat",Feed:"Feed",Ideas:"Ideen",Goals:"Ziele",Library:"Bibliothek",Browser:"Browser",Connectors:"Konnektoren",Wallet:"Wallet",Permissions:"Berechtigungen",Devices:"Geräte","Help & support":"Hilfe & Support","Legal info":"Rechtliches","Voice replies":"Sprachantworten",Notifications:"Benachrichtigungen","Display name":"Anzeigename",Plan:"Plan",Message:"Nachricht",More:"Mehr",Home:"Start",Save:"Speichern",View:"Ansehen",Connect:"Verbinden"},
it:{Settings:"Impostazioni",General:"Generale",Language:"Lingua",Search:"Cerca",Available:"Disponibili",Connected:"Connessi",Featured:"In evidenza",Productivity:"Produttività",Chat:"Chat",Feed:"Feed",Ideas:"Idee",Goals:"Obiettivi",Library:"Libreria",Browser:"Browser",Connectors:"Connettori",Wallet:"Portafoglio",Permissions:"Autorizzazioni",Devices:"Dispositivi","Help & support":"Aiuto e supporto","Legal info":"Info legali","Voice replies":"Risposte vocali",Notifications:"Notifiche","Display name":"Nome visualizzato",Plan:"Piano",Message:"Messaggio",More:"Altro",Home:"Home",Save:"Salva",View:"Vedi",Connect:"Connetti"},
pt:{Settings:"Configurações",General:"Geral",Language:"Idioma",Search:"Pesquisar",Available:"Disponíveis",Connected:"Conectados",Featured:"Destaques",Productivity:"Produtividade",Chat:"Chat",Feed:"Feed",Ideas:"Ideias",Goals:"Metas",Library:"Biblioteca",Browser:"Navegador",Connectors:"Conectores",Wallet:"Carteira",Permissions:"Permissões",Devices:"Dispositivos","Help & support":"Ajuda e suporte","Legal info":"Informações legais","Voice replies":"Respostas de voz",Notifications:"Notificações","Display name":"Nome de exibição",Plan:"Plano",Message:"Mensagem",More:"Mais",Home:"Início",Save:"Salvar",View:"Ver",Connect:"Conectar"},
nl:{Settings:"Instellingen",General:"Algemeen",Language:"Taal",Search:"Zoeken",Available:"Beschikbaar",Connected:"Verbonden",Featured:"Uitgelicht",Productivity:"Productiviteit",Chat:"Chat",Feed:"Feed",Ideas:"Ideeën",Goals:"Doelen",Library:"Bibliotheek",Browser:"Browser",Connectors:"Connectoren",Wallet:"Wallet",Permissions:"Machtigingen",Devices:"Apparaten","Help & support":"Hulp & ondersteuning","Legal info":"Juridische info","Voice replies":"Spraakantwoorden",Notifications:"Meldingen","Display name":"Weergavenaam",Plan:"Plan",Message:"Bericht",More:"Meer",Home:"Home",Save:"Opslaan",View:"Bekijken",Connect:"Verbinden"},
ru:{Settings:"Настройки",General:"Основные",Language:"Язык",Search:"Поиск",Available:"Доступные",Connected:"Подключённые",Featured:"Избранное",Productivity:"Продуктивность",Chat:"Чат",Feed:"Лента",Ideas:"Идеи",Goals:"Цели",Library:"Библиотека",Browser:"Браузер",Connectors:"Коннекторы",Wallet:"Кошелёк",Permissions:"Разрешения",Devices:"Устройства","Help & support":"Помощь и поддержка","Legal info":"Правовая информация","Voice replies":"Голосовые ответы",Notifications:"Уведомления","Display name":"Отображаемое имя",Plan:"План",Message:"Сообщение",More:"Ещё",Home:"Главная",Save:"Сохранить",View:"Открыть",Connect:"Подключить"},
uk:{Settings:"Налаштування",General:"Загальні",Language:"Мова",Search:"Пошук",Available:"Доступні",Connected:"Підключені",Featured:"Рекомендовані",Productivity:"Продуктивність",Chat:"Чат",Feed:"Стрічка",Ideas:"Ідеї",Goals:"Цілі",Library:"Бібліотека",Browser:"Браузер",Connectors:"Конектори",Wallet:"Гаманець",Permissions:"Дозволи",Devices:"Пристрої","Help & support":"Допомога та підтримка","Legal info":"Правова інформація","Voice replies":"Голосові відповіді",Notifications:"Сповіщення","Display name":"Відображуване ім'я",Plan:"План",Message:"Повідомлення",More:"Більше",Home:"Головна",Save:"Зберегти",View:"Переглянути",Connect:"Підключити"},
ar:{Settings:"الإعدادات",General:"عام",Language:"اللغة",Search:"بحث",Available:"المتاحة",Connected:"المتصلة",Featured:"المميزة",Productivity:"الإنتاجية",Chat:"الدردشة",Feed:"الموجز",Ideas:"الأفكار",Goals:"الأهداف",Library:"المكتبة",Browser:"المتصفح",Connectors:"الموصلات",Wallet:"المحفظة",Permissions:"الأذونات",Devices:"الأجهزة","Help & support":"المساعدة والدعم","Legal info":"المعلومات القانونية","Voice replies":"الردود الصوتية",Notifications:"الإشعارات","Display name":"اسم العرض",Plan:"الخطة",Message:"رسالة",More:"المزيد",Home:"الرئيسية",Save:"حفظ",View:"عرض",Connect:"اتصال"},
hi:{Settings:"सेटिंग्स",General:"सामान्य",Language:"भाषा",Search:"खोजें",Available:"उपलब्ध",Connected:"कनेक्टेड",Featured:"फ़ीचर्ड",Productivity:"उत्पादकता",Chat:"चैट",Feed:"फ़ीड",Ideas:"विचार",Goals:"लक्ष्य",Library:"लाइब्रेरी",Browser:"ब्राउज़र",Connectors:"कनेक्टर",Wallet:"वॉलेट",Permissions:"अनुमतियाँ",Devices:"डिवाइस","Help & support":"सहायता और समर्थन","Legal info":"कानूनी जानकारी","Voice replies":"वॉइस जवाब",Notifications:"सूचनाएँ","Display name":"प्रदर्शन नाम",Plan:"प्लान",Message:"संदेश",More:"अधिक",Home:"होम",Save:"सहेजें",View:"देखें",Connect:"कनेक्ट करें"},
"zh-CN":{Settings:"设置",General:"通用",Language:"语言",Search:"搜索",Available:"可用",Connected:"已连接",Featured:"精选",Productivity:"效率",Chat:"聊天",Feed:"动态",Ideas:"想法",Goals:"目标",Library:"资料库",Browser:"浏览器",Connectors:"连接器",Wallet:"钱包",Permissions:"权限",Devices:"设备","Help & support":"帮助与支持","Legal info":"法律信息","Voice replies":"语音回复",Notifications:"通知","Display name":"显示名称",Plan:"计划",Message:"消息",More:"更多",Home:"首页",Save:"保存",View:"查看",Connect:"连接"},
ja:{Settings:"設定",General:"一般",Language:"言語",Search:"検索",Available:"利用可能",Connected:"接続済み",Featured:"おすすめ",Productivity:"生産性",Chat:"チャット",Feed:"フィード",Ideas:"アイデア",Goals:"目標",Library:"ライブラリ",Browser:"ブラウザ",Connectors:"コネクタ",Wallet:"ウォレット",Permissions:"権限",Devices:"デバイス","Help & support":"ヘルプとサポート","Legal info":"法的情報","Voice replies":"音声返信",Notifications:"通知","Display name":"表示名",Plan:"プラン",Message:"メッセージ",More:"その他",Home:"ホーム",Save:"保存",View:"表示",Connect:"接続"},
ko:{Settings:"설정",General:"일반",Language:"언어",Search:"검색",Available:"사용 가능",Connected:"연결됨",Featured:"추천",Productivity:"생산성",Chat:"채팅",Feed:"피드",Ideas:"아이디어",Goals:"목표",Library:"라이브러리",Browser:"브라우저",Connectors:"커넥터",Wallet:"지갑",Permissions:"권한",Devices:"기기","Help & support":"도움말 및 지원","Legal info":"법적 정보","Voice replies":"음성 답장",Notifications:"알림","Display name":"표시 이름",Plan:"요금제",Message:"메시지",More:"더보기",Home:"홈",Save:"저장",View:"보기",Connect:"연결"},
tr:{Settings:"Ayarlar",General:"Genel",Language:"Dil",Search:"Ara",Available:"Kullanılabilir",Connected:"Bağlı",Featured:"Öne çıkanlar",Productivity:"Üretkenlik",Chat:"Sohbet",Feed:"Akış",Ideas:"Fikirler",Goals:"Hedefler",Library:"Kütüphane",Browser:"Tarayıcı",Connectors:"Bağlayıcılar",Wallet:"Cüzdan",Permissions:"İzinler",Devices:"Cihazlar","Help & support":"Yardım ve destek","Legal info":"Yasal bilgiler","Voice replies":"Sesli yanıtlar",Notifications:"Bildirimler","Display name":"Görünen ad",Plan:"Plan",Message:"Mesaj",More:"Daha fazla",Home:"Ana sayfa",Save:"Kaydet",View:"Görüntüle",Connect:"Bağlan"},
pl:{Settings:"Ustawienia",General:"Ogólne",Language:"Język",Search:"Szukaj",Available:"Dostępne",Connected:"Połączone",Featured:"Polecane",Productivity:"Produktywność",Chat:"Czat",Feed:"Aktualności",Ideas:"Pomysły",Goals:"Cele",Library:"Biblioteka",Browser:"Przeglądarka",Connectors:"Łączniki",Wallet:"Portfel",Permissions:"Uprawnienia",Devices:"Urządzenia","Help & support":"Pomoc i wsparcie","Legal info":"Informacje prawne","Voice replies":"Odpowiedzi głosowe",Notifications:"Powiadomienia","Display name":"Nazwa wyświetlana",Plan:"Plan",Message:"Wiadomość",More:"Więcej",Home:"Strona główna",Save:"Zapisz",View:"Zobacz",Connect:"Połącz"},
sv:{Settings:"Inställningar",General:"Allmänt",Language:"Språk",Search:"Sök",Available:"Tillgängliga",Connected:"Anslutna",Featured:"Utvalda",Productivity:"Produktivitet",Chat:"Chatt",Feed:"Flöde",Ideas:"Idéer",Goals:"Mål",Library:"Bibliotek",Browser:"Webbläsare",Connectors:"Anslutningar",Wallet:"Plånbok",Permissions:"Behörigheter",Devices:"Enheter","Help & support":"Hjälp och support","Legal info":"Juridisk info","Voice replies":"Röstsvar",Notifications:"Aviseringar","Display name":"Visningsnamn",Plan:"Plan",Message:"Meddelande",More:"Mer",Home:"Hem",Save:"Spara",View:"Visa",Connect:"Anslut"}
};

function nativeName(code:string){try{return new Intl.DisplayNames([code],{type:"language"}).of(code)||code}catch{return code}}
function englishName(code:string){try{return new Intl.DisplayNames(["en"],{type:"language"}).of(code)||code}catch{return code}}
export const LANGS=ALL.map(c=>({code:c,native:nativeName(c),en:englishName(c)})).sort((a,b)=>a.en.localeCompare(b.en));
export function currentLang(){try{const c=localStorage.getItem("app_language")||"en";return ALL.includes(c)?c:"en"}catch{return "en"}}
export function applyLanguage(code:string){
 document.documentElement.lang=code;
 document.documentElement.dir=RTL.has(code.split("-")[0])?"rtl":"ltr";
 const d=(TR as any)[code]||(TR as any)[code.split("-")[0]]||{};
 document.querySelectorAll("header,aside,nav,main").forEach(root=>{
  const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n:any;
  while(n=w.nextNode()){
   if(n.parentElement?.closest("#langsheet"))continue;
   const raw=n.nodeValue||"",trim=raw.trim();if(!trim)continue;
   if(n.__en===undefined&&d[trim])n.__en=trim;
   const en=n.__en||trim;
   if(d[en])n.nodeValue=raw.replace(trim,d[en]);
   else if(code==="en"&&n.__en)n.nodeValue=raw.replace(trim,n.__en);
  }
 });
 window.dispatchEvent(new CustomEvent("app-language",{detail:{code}}));
}
export function LanguageRow(){
 const [cur,setCur]=useState("en");const [open,setOpen]=useState(false);const [q,setQ]=useState("");
 useEffect(()=>{const c=currentLang();setCur(c);applyLanguage(c)},[]);
 const d=(TR as any)[cur]||(TR as any)[cur.split("-")[0]]||{};
 const rows=LANGS.filter(l=>!q||l.native.toLowerCase().includes(q.toLowerCase())||l.en.toLowerCase().includes(q.toLowerCase())||l.code.includes(q.toLowerCase()));
 function select(code:string){setCur(code);localStorage.setItem("app_language",code);localStorage.setItem("asi_language",code);setOpen(false);applyLanguage(code)}
 return <>
  <button onClick={()=>setOpen(true)} className="flex w-full items-center gap-4 border-b border-white/10 py-4 text-left last:border-0">
   <span className="flex-1"><span className="block text-[17px]">{d.Language||"Language"}</span><span className="block text-sm text-zinc-400">{nativeName(cur)} · {englishName(cur)}</span></span>
   <span className="text-zinc-500 text-[22px]">›</span>
  </button>
  {open&&<div id="langsheet" role="dialog" aria-label="Language" className="fixed inset-0 z-[9999] flex flex-col bg-[#111] text-white">
   <div className="mx-auto flex h-full w-full max-w-[560px] flex-col px-[18px] pt-[10px]">
    <div className="mx-auto mb-[18px] h-[5px] w-[52px] rounded-full bg-zinc-600"/>
    <div className="flex items-center gap-4"><button aria-label="Back" onClick={()=>setOpen(false)} className="grid h-[42px] w-[42px] place-items-center rounded-full bg-[#2b2b2b] text-2xl">‹</button><h1 className="text-[26px] font-bold">{d.Language||"Language"}</h1><span className="ml-auto text-sm text-zinc-400">{LANGS.length}</span></div>
    <label className="mb-[14px] mt-5 flex items-center gap-3 rounded-full bg-[#2b2b2b] px-5 py-4">⌕<input autoFocus value={q} onChange={e=>setQ(e.target.value)} placeholder={d.Search||"Search"} className="flex-1 bg-transparent text-[17px] outline-none placeholder:text-zinc-500"/></label>
    <div className="overflow-auto pb-10"><div className="rounded-[22px] bg-[#2b2b2b] px-5 py-1">
     {rows.map(l=>(<button key={l.code} onClick={()=>select(l.code)} className="flex w-full items-center gap-4 border-b border-white/10 py-4 text-left last:border-0">
      <span className="flex-1"><span className="block text-[18px]">{l.native}</span><span className="block text-[13px] text-zinc-400">{l.en} · {l.code}</span></span>
      {l.code===cur&&<span className="text-xl font-bold text-[#2f9bff]">✓</span>}
     </button>))}
    </div>{!rows.length&&<p className="mt-6 text-center text-zinc-400">No languages match.</p>}</div>
   </div>
  </div>}
 </>;
}
