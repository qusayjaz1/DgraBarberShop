
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const api = async (action, method="GET", body=null, params={}) => {
  const qs = new URLSearchParams({action,...params});
  const r = await fetch(`/.netlify/functions/api?${qs}`, {
    method, headers:{"content-type":"application/json"}, body:body?JSON.stringify(body):undefined
  });
  const j = await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(j.error||"Request failed");
  return j;
};
const toast=(t,ok=true)=>{const d=document.createElement("div");d.className=`toast ${ok?"ok":"err"}`;d.textContent=t;$("#toast").append(d);setTimeout(()=>d.remove(),3500)}
const fmtPhone=p=>String(p||"").replace(/\D/g,"");
const wa = p => `https://wa.me/${fmtPhone(p)}`;
const tel = p => `tel:${String(p||"").replace(/[^\d+]/g,"")}`;
let boot={barbers:[],settings:{}}, barberSession=null, adminSession="", activeBooking=null;

function reveal(){
  const io=new IntersectionObserver(es=>es.forEach(e=>e.isIntersecting&&e.target.classList.add("show")),{threshold:.08});
  $$(".reveal").forEach(el=>io.observe(el));
}
$("#menuBtn").onclick=()=>$("#nav").classList.toggle("open");
$$("nav a").forEach(a=>a.onclick=()=>$("#nav").classList.remove("open"));

async function init(){
  boot=await api("bootstrap");
  $("#announcement").textContent=boot.settings.announcement||"";
  const min=new Date().toISOString().slice(0,10);
  $("#bookDate").min=min; $("#bookDate").value=min;
  fillBarbers();
  reveal();
}
function fillBarbers(){
  const opts=`<option value="">Choose barber</option>`+boot.barbers.map(b=>`<option value="${b.id}">${b.name}</option>`).join("");
  $("#bookBarber").innerHTML=opts;
  $("#barberLoginSelect").innerHTML=boot.barbers.map(b=>`<option value="${b.id}">${b.name}</option>`).join("");
  renderBarberPreview(boot.barbers[0]);
}
function renderBarberPreview(b){
  if(!b){$("#barberPreview").innerHTML="<p class='muted'>Choose a barber to see details.</p>";return}
  $("#barberPreview").innerHTML=`
    <div class="barber-avatar">✂</div><div class="eyebrow">YOUR BARBER</div><h3>${b.name}</h3>
    <p class="muted">${b.bio||""}</p>
    <div class="info-row">
      ${b.phone?`<a class="pill gold" href="${tel(b.phone)}">☎ Call ${b.phone}</a>`:""}
      ${b.whatsapp?`<a class="pill gold" target="_blank" href="${wa(b.whatsapp)}">◉ WhatsApp</a>`:""}
    </div>
    <div class="info-row">${(b.services||[]).map(s=>`<span class="pill">${s.name} · ${s.price}${boot.settings.currency}</span>`).join("")}</div>`;
}
$("#bookBarber").onchange=()=>{
  const b=boot.barbers.find(x=>x.id===$("#bookBarber").value);
  renderBarberPreview(b);
  $("#bookService").innerHTML=`<option value="">Choose service</option>`+(b?.services||[]).map(s=>`<option value="${s.id}">${s.name} · ${s.duration} min · ${s.price}${boot.settings.currency}</option>`).join("");
  loadSlots();
};
$("#bookService").onchange=loadSlots; $("#bookDate").onchange=loadSlots;
async function loadSlots(){
  const barberId=$("#bookBarber").value, serviceId=$("#bookService").value, date=$("#bookDate").value;
  if(!barberId||!serviceId||!date){$("#bookTime").innerHTML="<option value=''>Choose barber, service and date</option>";return}
  try{
    const {slots}=await api("slots","GET",null,{barberId,serviceId,date});
    $("#bookTime").innerHTML=slots.length?`<option value="">Choose time</option>`+slots.map(s=>`<option>${s}</option>`).join(""):`<option value="">No times available</option>`;
  }catch(e){toast(e.message,false)}
}
$("#bookingForm").onsubmit=async e=>{
  e.preventDefault();
  try{
    const r=await api("book","POST",{
      name:$("#custName").value,phone:$("#custPhone").value,barberId:$("#bookBarber").value,
      serviceId:$("#bookService").value,date:$("#bookDate").value,start:$("#bookTime").value,notes:$("#bookNotes").value
    });
    const b=r.booking;
    $("#bookingResult").innerHTML=`<div class="result"><b>Reservation confirmed ✓</b><p>${b.date} at ${b.start} · ${b.serviceName}</p><p>Your booking code: <b>${b.code}</b></p><div class="info-row">${r.barber.phone?`<a class="pill gold" href="${tel(r.barber.phone)}">Call barber</a>`:""}${r.barber.whatsapp?`<a class="pill gold" target="_blank" href="${wa(r.barber.whatsapp)}">WhatsApp barber</a>`:""}</div></div>`;
    toast("Reservation confirmed");loadSlots();
  }catch(e){$("#bookingResult").innerHTML=`<div class="result error">${e.message}</div>`}
};

$("#findBookingForm").onsubmit=async e=>{
  e.preventDefault();
  try{
    const r=await api("findBooking","POST",{phone:$("#managePhone").value,code:$("#manageCode").value});
    activeBooking={...r,phone:$("#managePhone").value,code:$("#manageCode").value};
    renderManage();
  }catch(e){$("#manageResult").innerHTML=`<div class="result error">${e.message}</div>`}
}
function renderManage(){
  const {booking:b,barber}=activeBooking;
  $("#manageResult").innerHTML=`<div class="result"><h3>${b.serviceName}</h3><p>${b.date} at ${b.start} · ${b.status}</p><p>Barber: ${barber?.name||""}</p>
  <div class="info-row">${barber?.phone?`<a class="pill gold" href="${tel(barber.phone)}">Call</a>`:""}${barber?.whatsapp?`<a class="pill gold" target="_blank" href="${wa(barber.whatsapp)}">WhatsApp</a>`:""}</div>
  ${b.status!=="cancelled"?`<div class="form-grid" style="margin-top:15px"><label>New date<input id="newDate" type="date" value="${b.date}"></label><label>New time<input id="newTime" type="time" value="${b.start}"></label><button id="rescheduleBtn" class="btn primary">Reschedule</button><button id="cancelBtn" class="btn danger">Cancel booking</button></div>`:""}</div>`;
  if($("#rescheduleBtn")) $("#rescheduleBtn").onclick=async()=>{
    try{const r=await api("customerUpdate","POST",{phone:activeBooking.phone,code:activeBooking.code,mode:"reschedule",date:$("#newDate").value,start:$("#newTime").value});activeBooking.booking=r.booking;renderManage();toast("Booking updated")}catch(e){toast(e.message,false)}
  };
  if($("#cancelBtn")) $("#cancelBtn").onclick=async()=>{
    if(!confirm("Cancel this booking?"))return;
    try{const r=await api("customerUpdate","POST",{phone:activeBooking.phone,code:activeBooking.code,mode:"cancel"});activeBooking.booking=r.booking;renderManage();toast("Booking cancelled")}catch(e){toast(e.message,false)}
  };
}

$("#barberLoginForm").onsubmit=async e=>{
  e.preventDefault();
  try{
    const barberId=$("#barberLoginSelect").value,pin=$("#barberPin").value;
    await api("barberLogin","POST",{barberId,pin});
    barberSession={barberId,pin}; $("#barberLoginCard").classList.add("hidden"); $("#barberDashboard").classList.remove("hidden"); await loadBarberDash(); toast("Barber portal opened");
  }catch(e){toast(e.message,false)}
};
async function loadBarberDash(){
  const d=await api("barberData","POST",barberSession); const b=d.barber, books=d.bookings;
  $("#barberDashboard").innerHTML=`<div class="dashboard">
    <div class="dash-grid">
      <div class="stat"><b>${books.filter(x=>x.status!=="cancelled").length}</b><span>Total bookings</span></div>
      <div class="stat"><b>${books.filter(x=>x.date===new Date().toISOString().slice(0,10)&&x.status!=="cancelled").length}</b><span>Today</span></div>
      <div class="stat"><b>${b.services.length}</b><span>Services</span></div>
      <div class="stat"><b>${b.blocked.length}</b><span>Blocked times</span></div>
    </div>
    <div class="tabs"><button class="tab active" data-btab="schedule">Bookings</button><button class="tab" data-btab="services">Services</button><button class="tab" data-btab="availability">Availability</button><button class="tab" data-btab="profile">Profile</button><button class="tab" data-btab="messages">Messages</button></div>
    <div id="b-schedule" class="panel active">${bookingTable(books,false)}</div>
    <div id="b-services" class="panel"><div class="split"><div><h3>Your services</h3>${b.services.map(s=>`<div class="service-card"><b>${s.name}</b><p class="muted">${s.duration} min · ${s.price}${boot.settings.currency}</p><button class="icon-btn" data-del-service="${s.id}">Delete</button></div>`).join("")}</div>
    <form id="addServiceForm" class="card form-grid"><h3 class="full">Add service</h3><label>Name<input id="svcName"></label><label>Price<input id="svcPrice" type="number"></label><label>Duration minutes<input id="svcDuration" type="number" value="30"></label><button class="btn primary full">Add service</button></form></div></div>
    <div id="b-availability" class="panel"><div class="split"><div><h3>Blocked times</h3>${b.blocked.map(x=>`<div class="block-card"><b>${x.date}</b><p class="muted">${x.allDay?"Whole day":`${x.start}–${x.end}`} · ${x.reason}</p><button class="icon-btn" data-unblock="${x.id}">Remove</button></div>`).join("")||"<p class='muted'>No blocked times.</p>"}</div>
    <form id="blockForm" class="card form-grid"><h3 class="full">Close booking time</h3><label>Date<input id="blkDate" type="date"></label><label>Whole day<select id="blkAll"><option value="false">No</option><option value="true">Yes</option></select></label><label>From<input id="blkStart" type="time" value="12:00"></label><label>To<input id="blkEnd" type="time" value="13:00"></label><label class="full">Reason<input id="blkReason" placeholder="Break / personal / closed"></label><button class="btn primary full">Block time</button></form></div></div>
    <div id="b-profile" class="panel"><form id="barberProfileForm" class="card form-grid"><label>Name<input id="bpName" value="${esc(b.name)}"></label><label>Phone<input id="bpPhone" value="${esc(b.phone)}"></label><label>WhatsApp number<input id="bpWhatsapp" value="${esc(b.whatsapp)}"></label><label>New PIN<input id="bpNewPin" placeholder="Leave empty to keep"></label><label class="full">Bio<textarea id="bpBio">${esc(b.bio)}</textarea></label><div class="full info-row">${b.phone?`<a class="pill gold" href="${tel(b.phone)}">Test phone link</a>`:""}${b.whatsapp?`<a class="pill gold" target="_blank" href="${wa(b.whatsapp)}">Test WhatsApp</a>`:""}</div><button class="btn primary full">Save profile</button></form></div>
    <div id="b-messages" class="panel"><form id="barberMsgForm" class="card form-grid"><h3 class="full">Message customers</h3><label>Date<input id="bmDate" type="date" value="${new Date().toISOString().slice(0,10)}"></label><label class="full">Message<textarea id="bmText" placeholder="Good morning, today we are running 10 minutes late..."></textarea></label><button class="btn primary full">Queue message to all my bookings that day</button></form></div>
  </div>`;
  setupTabs("btab","b-");
  $$("[data-del-service]").forEach(x=>x.onclick=async()=>{await api("barberDeleteService","POST",{...barberSession,serviceId:x.dataset.delService});loadBarberDash()});
  $$("[data-unblock]").forEach(x=>x.onclick=async()=>{await api("barberUnblock","POST",{...barberSession,blockId:x.dataset.unblock});loadBarberDash()});
  $$("[data-status]").forEach(x=>x.onclick=async()=>{await api("barberBookingStatus","POST",{...barberSession,bookingId:x.dataset.status,status:x.dataset.value});loadBarberDash()});
  $("#addServiceForm").onsubmit=async e=>{e.preventDefault();await api("barberAddService","POST",{...barberSession,name:$("#svcName").value,price:$("#svcPrice").value,duration:$("#svcDuration").value});toast("Service added");loadBarberDash()};
  $("#blockForm").onsubmit=async e=>{e.preventDefault();await api("barberBlock","POST",{...barberSession,date:$("#blkDate").value,allDay:$("#blkAll").value==="true",start:$("#blkStart").value,end:$("#blkEnd").value,reason:$("#blkReason").value});toast("Time blocked");loadBarberDash()};
  $("#barberProfileForm").onsubmit=async e=>{e.preventDefault();await api("barberProfile","POST",{...barberSession,name:$("#bpName").value,phone:$("#bpPhone").value,whatsapp:$("#bpWhatsapp").value,bio:$("#bpBio").value,newPin:$("#bpNewPin").value});if($("#bpNewPin").value)barberSession.pin=$("#bpNewPin").value;toast("Profile saved");await refreshBoot();loadBarberDash()};
  $("#barberMsgForm").onsubmit=async e=>{e.preventDefault();const r=await api("queueMessage","POST",{barberId:barberSession.barberId,barberPin:barberSession.pin,date:$("#bmDate").value,text:$("#bmText").value});toast(`Queued for ${r.count} customers`)};
}
function bookingTable(books,admin){
  return `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Time</th><th>Customer</th><th>Phone</th><th>Service</th><th>Status</th><th>Actions</th></tr></thead><tbody>${books.slice().sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start)).map(b=>`<tr><td>${b.date}</td><td>${b.start}</td><td>${esc(b.name)}</td><td>${esc(b.phone)}</td><td>${esc(b.serviceName)}</td><td>${b.status}</td><td><div class="actions">${!admin?`<button class="icon-btn" data-status="${b.id}" data-value="completed">Complete</button><button class="icon-btn" data-status="${b.id}" data-value="cancelled">Cancel</button>`:`<button class="icon-btn" data-admin-status="${b.id}" data-value="completed">Complete</button><button class="icon-btn" data-admin-status="${b.id}" data-value="cancelled">Cancel</button>`}<a class="icon-btn" href="${tel(b.phone)}">Call</a><a class="icon-btn" target="_blank" href="${wa(b.phone)}">WhatsApp</a></div></td></tr>`).join("")||`<tr><td colspan="7" class="muted">No bookings yet.</td></tr>`}</tbody></table></div>`
}
function setupTabs(attr,prefix){
  $$(`[data-${attr}]`).forEach(t=>t.onclick=()=>{
    $$(`[data-${attr}]`).forEach(x=>x.classList.remove("active"));t.classList.add("active");
    const box=t.closest(".dashboard");box.querySelectorAll(".panel").forEach(p=>p.classList.remove("active"));box.querySelector(`#${prefix}${t.dataset[attr]}`).classList.add("active");
  });
}

$("#adminLoginForm").onsubmit=async e=>{
  e.preventDefault();
  try{await api("adminLogin","POST",{pin:$("#adminPin").value});adminSession=$("#adminPin").value;$("#adminPin").value="";$("#adminLoginCard").classList.add("hidden");$("#adminDashboard").classList.remove("hidden");loadAdminDash();toast("Admin portal opened")}catch(e){toast(e.message,false)}
}
async function loadAdminDash(){
  const d=await api("adminData","POST",{pin:adminSession});
  $("#adminDashboard").innerHTML=`<div class="dashboard">
    <div class="dash-grid"><div class="stat"><b>${d.bookings.length}</b><span>All bookings</span></div><div class="stat"><b>${d.barbers.length}</b><span>Barbers</span></div><div class="stat"><b>${d.bookings.filter(x=>x.date===new Date().toISOString().slice(0,10)&&x.status!=="cancelled").length}</b><span>Today</span></div><div class="stat"><b>${d.messages.filter(x=>!x.sent).length}</b><span>Queued messages</span></div></div>
    <div class="tabs"><button class="tab active" data-atab="bookings">Bookings</button><button class="tab" data-atab="barbers">Barbers</button><button class="tab" data-atab="settings">Shop settings</button><button class="tab" data-atab="messages">Messages</button></div>
    <div id="a-bookings" class="panel active">${bookingTable(d.bookings,true)}</div>
    <div id="a-barbers" class="panel"><div class="split"><div>${d.barbers.map(b=>`<div class="barber-card"><h3>${esc(b.name)}</h3><p class="muted">${esc(b.bio)}</p><div class="info-row"><span class="pill">${esc(b.phone)}</span><span class="pill">${b.services.length} services</span><a class="pill gold" href="${tel(b.phone)}">Call</a><a class="pill gold" target="_blank" href="${wa(b.whatsapp)}">WhatsApp</a></div><button class="icon-btn" data-del-barber="${b.id}">Delete barber</button></div>`).join("")}</div>
    <form id="addBarberForm" class="card form-grid"><h3 class="full">Add barber</h3><label>Name<input id="abName"></label><label>Barber PIN<input id="abPin" type="password" required></label><label>Phone<input id="abPhone"></label><label>WhatsApp<input id="abWhatsapp"></label><label class="full">Bio<textarea id="abBio"></textarea></label><button class="btn primary full">Add barber</button></form></div></div>
    <div id="a-settings" class="panel"><form id="settingsForm" class="card form-grid"><label>Shop name<input id="setName" value="${esc(d.settings.shopName)}"></label><label>Booking link<input id="setLink" value="${esc(d.settings.bookingLink||location.origin)}"></label><label>Opening hour<input id="setOpen" type="number" value="${d.settings.openHour}"></label><label>Closing hour<input id="setClose" type="number" value="${d.settings.closeHour}"></label><label>Slot size minutes<input id="setSlot" type="number" value="${d.settings.slotMinutes}"></label><label class="full">Announcement<textarea id="setAnn">${esc(d.settings.announcement)}</textarea></label><button class="btn primary full">Save settings</button><p class="full muted">Admin PIN is locked to 1234 in this build.</p></form></div>
    <div id="a-messages" class="panel"><div class="split"><form id="adminMsgForm" class="card form-grid"><h3 class="full">Send/queue bulk message</h3><label>Date<input id="amDate" type="date" value="${new Date().toISOString().slice(0,10)}"></label><label class="full">Message<textarea id="amText"></textarea></label><button class="btn primary full">Queue to all booked customers</button></form><div><h3>Message queue</h3>${d.messages.slice(-20).reverse().map(m=>`<div class="service-card"><b>${esc(m.phone)}</b><p>${esc(m.text)}</p><small>${m.type} · ${m.sent?"sent":"queued"}</small></div>`).join("")||"<p class='muted'>No messages yet.</p>"}</div></div></div>
  </div>`;
  setupTabs("atab","a-");
  $$("[data-admin-status]").forEach(x=>x.onclick=async()=>{await api("adminBookingStatus","POST",{pin:adminSession,bookingId:x.dataset.adminStatus,status:x.dataset.value});loadAdminDash()});
  $$("[data-del-barber]").forEach(x=>x.onclick=async()=>{if(confirm("Delete this barber?")){await api("adminDeleteBarber","POST",{pin:adminSession,barberId:x.dataset.delBarber});await refreshBoot();loadAdminDash()}});
  $("#addBarberForm").onsubmit=async e=>{e.preventDefault();await api("adminAddBarber","POST",{pin:adminSession,name:$("#abName").value,barberPin:$("#abPin").value,phone:$("#abPhone").value,whatsapp:$("#abWhatsapp").value,bio:$("#abBio").value});toast("Barber added");await refreshBoot();loadAdminDash()};
  $("#settingsForm").onsubmit=async e=>{e.preventDefault();await api("adminSaveSettings","POST",{pin:adminSession,settings:{shopName:$("#setName").value,bookingLink:$("#setLink").value,openHour:$("#setOpen").value,closeHour:$("#setClose").value,slotMinutes:$("#setSlot").value,announcement:$("#setAnn").value}});toast("Settings saved");await refreshBoot();loadAdminDash()};
  $("#adminMsgForm").onsubmit=async e=>{e.preventDefault();const r=await api("queueMessage","POST",{adminPin:adminSession,date:$("#amDate").value,text:$("#amText").value});toast(`Queued for ${r.count} customers`);loadAdminDash()};
}
async function refreshBoot(){boot=await api("bootstrap");fillBarbers();$("#announcement").textContent=boot.settings.announcement||""}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]))}

init().catch(e=>toast(e.message,false));
