import { getStore } from '@netlify/blobs';

const STORE='book-a-barber';
const KEY='database';

const seed={
  settings:{shopName:'BOOK A BARBER',bookingUrl:'',open:'09:00',close:'21:00',slotMinutes:30,adminPin:'1234',currency:'₪',autoConfirm:true,bookingMessage:'Your appointment at BOOK A BARBER is confirmed for {date} at {time}.',morningMessage:'Good morning! We are looking forward to seeing you today at BOOK A BARBER. Please arrive 5 minutes early.'},
  services:[
    {id:'svc1',name:'Classic Haircut',duration:30,price:60,icon:'✂️'},
    {id:'svc2',name:'Skin Fade',duration:45,price:80,icon:'⚡'},
    {id:'svc3',name:'Beard Trim',duration:20,price:40,icon:'🧔'},
    {id:'svc4',name:'Hair + Beard',duration:60,price:110,icon:'👑'}
  ],
  barbers:[
    {id:'b1',name:'Ahmad',specialty:'Fade Specialist',active:true},
    {id:'b2',name:'Omar',specialty:'Classic & Beard',active:true}
  ],
  bookings:[],blocks:[],messages:[]
};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json;charset=utf-8','cache-control':'no-store'}});
const text=(body,status=200,type='text/plain')=>new Response(body,{status,headers:{'content-type':type}});
const uid=(p='id')=>`${p}_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;
const norm=p=>(p||'').replace(/[^\d+]/g,'');
const tm=t=>{const [h,m]=t.split(':').map(Number);return h*60+m};
const mt=v=>`${String(Math.floor(v/60)).padStart(2,'0')}:${String(v%60).padStart(2,'0')}`;
const overlap=(a,b,c,d)=>tm(a)<tm(d)&&tm(c)<tm(b);
const render=(t,b)=>(t||'').replaceAll('{name}',b.customerName||'').replaceAll('{date}',b.date||'').replaceAll('{time}',b.time||'').replaceAll('{barber}',b.barberName||'').replaceAll('{service}',b.serviceName||'');
async function load(){const s=getStore({name:STORE,consistency:'strong'});let d=await s.get(KEY,{type:'json'});if(!d){d=structuredClone(seed);await s.setJSON(KEY,d);}return [s,d]}
async function save(s,d){await s.setJSON(KEY,d)}
function adminOk(req,d){return (req.headers.get('x-admin-pin')||'')===d.settings.adminPin}
function slots(d,date,barberId,serviceId){const svc=d.services.find(x=>x.id===serviceId);if(!svc)return[];const out=[];for(let t=tm(d.settings.open);t+svc.duration<=tm(d.settings.close);t+=d.settings.slotMinutes||30){const st=mt(t),et=mt(t+svc.duration);const booked=d.bookings.some(b=>b.status!=='cancelled'&&b.barberId===barberId&&b.date===date&&overlap(st,et,b.time,b.endTime));const blocked=d.blocks.some(bl=>(!bl.barberId||bl.barberId===barberId)&&bl.date===date&&overlap(st,et,bl.start,bl.end));if(!booked&&!blocked)out.push(st)}return out}
async function sms(to,body){const sid=process.env.TWILIO_ACCOUNT_SID,token=process.env.TWILIO_AUTH_TOKEN,from=process.env.TWILIO_FROM_NUMBER;if(!sid||!token||!from)return{ok:false,simulated:true,reason:'Twilio not configured'};const auth=btoa(`${sid}:${token}`);const form=new URLSearchParams({To:to,From:from,Body:body});const r=await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,{method:'POST',headers:{Authorization:`Basic ${auth}`,'Content-Type':'application/x-www-form-urlencoded'},body:form});return{ok:r.ok,status:r.status}}
async function queue(s,d,b,textBody,kind){const e={id:uid('msg'),bookingId:b?.id||null,to:b?.phone||'',text:textBody,kind,status:'queued',createdAt:new Date().toISOString()};d.messages.unshift(e);if(b?.phone){const r=await sms(norm(b.phone),textBody);e.status=r.ok?'sent':(r.simulated?'simulated':'failed');e.provider=r}await save(s,d);return e}

export default async(req)=>{
  try{
    const url=new URL(req.url);const path=(url.searchParams.get('path')||'').replace(/^\/+|\/+$/g,'');const [store,d]=await load();
    if(path==='config'&&req.method==='GET')return json({settings:{...d.settings,adminPin:undefined},services:d.services,barbers:d.barbers.filter(x=>x.active)});
    if(path==='slots'&&req.method==='GET')return json(slots(d,url.searchParams.get('date'),url.searchParams.get('barberId'),url.searchParams.get('serviceId')));
    if(path==='bookings'&&req.method==='POST'){const b=await req.json();const svc=d.services.find(x=>x.id===b.serviceId),barber=d.barbers.find(x=>x.id===b.barberId);if(!svc||!barber)return json({error:'Choose a valid barber and service'},400);if(!slots(d,b.date,b.barberId,b.serviceId).includes(b.time))return json({error:'That time is no longer available'},409);const booking={id:uid('bk'),customerName:b.customerName,phone:b.phone,serviceId:b.serviceId,serviceName:svc.name,barberId:b.barberId,barberName:barber.name,date:b.date,time:b.time,endTime:mt(tm(b.time)+svc.duration),status:'booked',createdAt:new Date().toISOString(),manageCode:Math.random().toString(36).slice(2,8).toUpperCase()};d.bookings.unshift(booking);await save(store,d);if(d.settings.autoConfirm)await queue(store,d,booking,render(d.settings.bookingMessage,booking),'auto-confirm');return json(booking,201)}
    if(path==='manage'&&req.method==='GET'){const code=(url.searchParams.get('code')||'').toUpperCase(),phone=norm(url.searchParams.get('phone'));return json(d.bookings.filter(b=>b.manageCode===code&&norm(b.phone)===phone))}
    let m=path.match(/^bookings\/([^/]+)$/);if(m&&req.method==='PUT'){const b=d.bookings.find(x=>x.id===m[1]);if(!b)return json({error:'Not found'},404);const body=await req.json();if(!adminOk(req,d)&&!((body.manageCode||'').toUpperCase()===b.manageCode&&norm(body.phone)===norm(b.phone)))return json({error:'Not allowed'},403);if(body.action==='cancel'){b.status='cancelled';await save(store,d);return json(b)}if(body.action==='reschedule'){if(!slots(d,body.date,b.barberId,b.serviceId).includes(body.time))return json({error:'That time is not available'},409);const svc=d.services.find(x=>x.id===b.serviceId);b.date=body.date;b.time=body.time;b.endTime=mt(tm(body.time)+svc.duration);await save(store,d);return json(b)}return json({error:'Unknown action'},400)}
    if(path==='admin/login'&&req.method==='POST'){const b=await req.json();return b.pin===d.settings.adminPin?json({ok:true}):json({ok:false},401)}
    if(path==='admin/dashboard'&&req.method==='GET'){if(!adminOk(req,d))return json({error:'Forbidden'},403);return json(d)}
    if(path==='admin/blocks'&&req.method==='POST'){if(!adminOk(req,d))return json({error:'Forbidden'},403);const b=await req.json();const bl={id:uid('bl'),date:b.date,start:b.start,end:b.end,barberId:b.barberId||'',reason:b.reason||'Blocked'};d.blocks.unshift(bl);await save(store,d);return json(bl,201)}
    m=path.match(/^admin\/blocks\/([^/]+)$/);if(m&&req.method==='DELETE'){if(!adminOk(req,d))return json({error:'Forbidden'},403);d.blocks=d.blocks.filter(x=>x.id!==m[1]);await save(store,d);return json({ok:true})}
    if(path==='admin/settings'&&req.method==='PUT'){if(!adminOk(req,d))return json({error:'Forbidden'},403);const b=await req.json();d.settings={...d.settings,...b,adminPin:d.settings.adminPin};await save(store,d);return json(d.settings)}
    if(path==='admin/messages/send'&&req.method==='POST'){if(!adminOk(req,d))return json({error:'Forbidden'},403);const b=await req.json();const targets=d.bookings.filter(x=>x.status==='booked'&&(!b.date||x.date===b.date));const arr=[];for(const bk of targets)arr.push(await queue(store,d,bk,render(b.text||d.settings.morningMessage,bk),'bulk'));return json({count:arr.length,messages:arr})}
    if(path==='admin/message-one'&&req.method==='POST'){if(!adminOk(req,d))return json({error:'Forbidden'},403);const body=await req.json(),bk=d.bookings.find(x=>x.id===body.bookingId);if(!bk)return json({error:'Booking not found'},404);return json(await queue(store,d,bk,render(body.text,bk),'manual'))}
    if(path==='twilio/voice'&&req.method==='POST'){const base=d.settings.bookingUrl||url.origin;return text(`<?xml version="1.0" encoding="UTF-8"?><Response><Gather numDigits="1" action="${base}/twilio/voice-choice" method="POST"><Say>Welcome to ${d.settings.shopName}. Press 1 to receive our booking link by text message. Press 2 to continue the call.</Say></Gather><Say>No selection received. Goodbye.</Say></Response>`,200,'text/xml')}
    if(path==='twilio/voice-choice'&&req.method==='POST'){const form=Object.fromEntries(new URLSearchParams(await req.text()));const base=d.settings.bookingUrl||url.origin;if(form.Digits==='1'){await sms(form.From,`Book your appointment here: ${base}`);return text('<?xml version="1.0"?><Response><Say>We sent you the booking link. Goodbye.</Say><Hangup/></Response>',200,'text/xml')}return text('<?xml version="1.0"?><Response><Say>Please stay on the line.</Say><Dial/></Response>',200,'text/xml')}
    return json({error:'Not found',path},404);
  }catch(e){console.error(e);return json({error:e?.message||'Server error'},500)}
};
