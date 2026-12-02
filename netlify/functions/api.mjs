
import { getStore } from "@netlify/blobs";

const STORE = "dgra-barbershop-pro";
const KEY = "database-v2";

const isAdminPin = value => typeof value === "string" && value.length > 0 && value === process.env.ADMIN_PIN;
const isBarberPin = (barber, value) => typeof value === "string" && value.length > 0 && value === barber.pin;

const defaultDb = () => ({
  settings: {
    shopName: "BOOK A BARBER",

    bookingLink: "",
    currency: "₪",
    openHour: 9,
    closeHour: 21,
    slotMinutes: 30,
    announcement: "Fresh cuts. Easy booking. Your time, your style."
  },
  barbers: [
    {
      id: "b1",
      name: "Ahmad",
      pin: process.env.BARBER_ONE_PIN || null,
      phone: "",
      whatsapp: "",
      bio: "Fade, taper and modern cuts specialist",
      photo: "",
      active: true,
      services: [
        { id: "s1", name: "Classic Haircut", duration: 30, price: 60 },
        { id: "s2", name: "Skin Fade", duration: 45, price: 80 },
        { id: "s3", name: "Hair + Beard", duration: 60, price: 100 }
      ],
      blocked: []
    },
    {
      id: "b2",
      name: "Omar",
      pin: process.env.BARBER_TWO_PIN || null,
      phone: "",
      whatsapp: "",
      bio: "Beard styling and clean classic cuts",
      photo: "",
      active: true,
      services: [
        { id: "s4", name: "Beard Trim", duration: 30, price: 40 },
        { id: "s5", name: "Classic Haircut", duration: 30, price: 60 }
      ],
      blocked: []
    }
  ],
  bookings: [],
  messages: []
});

async function readDb() {
  const store = getStore(STORE);
  let db;
  try {
    db = await store.get(KEY, { type: "json" });
  } catch {}
  if (!db || typeof db !== "object") db = defaultDb();

  db.settings = { ...defaultDb().settings, ...(db.settings || {}) };
  delete db.settings.adminPin;
  db.barbers = Array.isArray(db.barbers) ? db.barbers : defaultDb().barbers;
  db.bookings = Array.isArray(db.bookings) ? db.bookings : [];
  db.messages = Array.isArray(db.messages) ? db.messages : [];

  await store.setJSON(KEY, db);
  return db;
}

async function saveDb(db) {
  const store = getStore(STORE);

  await store.setJSON(KEY, db);
}

const response = (statusCode, body) => ({
  statusCode,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type"
  },
  body: JSON.stringify(body)
});

const bodyOf = (event) => {
  try { return event.body ? JSON.parse(event.body) : {}; } catch { return {}; }
};

const uid = (p="id") => p + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2,7);

const sanitizePhone = p => String(p || "").replace(/\D/g,"");
const overlaps = (start1,end1,start2,end2) => start1 < end2 && start2 < end1;
const toMin = (t) => {
  const [h,m] = String(t).split(":").map(Number);
  return h*60+m;
};
const fromMin = (m) => `${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`;

function isBlocked(barber, date, start, end) {
  return (barber.blocked || []).some(b => {
    if (b.date !== date) return false;
    if (b.allDay) return true;
    return overlaps(toMin(start), toMin(end), toMin(b.start), toMin(b.end));
  });
}

function bookedOverlap(db, barberId, date, start, end, ignoreId=null) {
  return db.bookings.some(b =>
    b.id !== ignoreId &&
    b.barberId === barberId &&
    b.date === date &&
    b.status !== "cancelled" &&
    overlaps(toMin(start), toMin(end), toMin(b.start), toMin(b.end))
  );
}

function publicDb(db) {
  return {
    settings: {
      shopName: db.settings.shopName,
      currency: db.settings.currency,
      openHour: db.settings.openHour,
      closeHour: db.settings.closeHour,
      slotMinutes: db.settings.slotMinutes,
      announcement: db.settings.announcement,
      bookingLink: db.settings.bookingLink
    },
    barbers: db.barbers.filter(b=>b.active).map(b => ({
      id:b.id,name:b.name,phone:b.phone,whatsapp:b.whatsapp,bio:b.bio,photo:b.photo,
      active:b.active,services:b.services
    }))
  };
}

export async function handler(event) {
  if (event.httpMethod === "OPTIONS") return response(200,{ok:true});
  const db = await readDb();
  const q = event.queryStringParameters || {};
  const action = q.action || "";
  const data = bodyOf(event);

  try {
    if (action === "bootstrap" && event.httpMethod === "GET") {
      return response(200, publicDb(db));
    }

    if (action === "slots" && event.httpMethod === "GET") {
      const barber = db.barbers.find(b=>b.id===q.barberId && b.active);
      const service = barber?.services?.find(s=>s.id===q.serviceId);
      if (!barber || !service || !q.date) return response(400,{error:"Missing barber, service or date"});
      const slots = [];
      for (let m=db.settings.openHour*60; m + service.duration <= db.settings.closeHour*60; m += db.settings.slotMinutes) {
        const start = fromMin(m), end = fromMin(m + service.duration);
        if (!isBlocked(barber,q.date,start,end) && !bookedOverlap(db,barber.id,q.date,start,end)) {
          slots.push(start);
        }
      }
      return response(200,{slots});
    }

    if (action === "book" && event.httpMethod === "POST") {
      const barber = db.barbers.find(b=>b.id===data.barberId && b.active);
      const service = barber?.services?.find(s=>s.id===data.serviceId);
      if (!barber || !service) return response(400,{error:"Invalid barber or service"});
      if (!data.name || !data.phone || !data.date || !data.start) return response(400,{error:"Please complete all booking details"});
      const end = fromMin(toMin(data.start)+service.duration);
      if (isBlocked(barber,data.date,data.start,end) || bookedOverlap(db,barber.id,data.date,data.start,end)) {
        return response(409,{error:"This time is no longer available"});
      }
      const code = Math.random().toString(36).slice(2,8).toUpperCase();
      const booking = {
        id: uid("bk"), code, name:data.name.trim(), phone:data.phone.trim(),
        barberId:barber.id, serviceId:service.id, serviceName:service.name,
        date:data.date, start:data.start, end, price:service.price,
        status:"confirmed", notes:data.notes||"", createdAt:new Date().toISOString()
      };
      db.bookings.push(booking);
      db.messages.push({
        id:uid("msg"), bookingId:booking.id, phone:booking.phone,
        text:`Your BOOK A BARBER reservation is confirmed for ${booking.date} at ${booking.start} with ${barber.name}. Booking code: ${booking.code}`,
        type:"automatic-confirmation", sent:false, createdAt:new Date().toISOString()
      });
      await saveDb(db);
      return response(200,{booking, barber:{name:barber.name,phone:barber.phone,whatsapp:barber.whatsapp}});
    }

    if (action === "findBooking" && event.httpMethod === "POST") {
      const phone = sanitizePhone(data.phone);
      const code = String(data.code||"").toUpperCase();
      const b = db.bookings.find(x=>sanitizePhone(x.phone)===phone && x.code===code);
      if (!b) return response(404,{error:"Booking not found"});
      const barber = db.barbers.find(x=>x.id===b.barberId);
      return response(200,{booking:b,barber});
    }

    if (action === "customerUpdate" && event.httpMethod === "POST") {
      const phone = sanitizePhone(data.phone);
      const code = String(data.code||"").toUpperCase();
      const b = db.bookings.find(x=>sanitizePhone(x.phone)===phone && x.code===code);
      if (!b) return response(404,{error:"Booking not found"});
      const barber = db.barbers.find(x=>x.id===b.barberId);
      if (data.mode === "cancel") {
        b.status = "cancelled";
      } else {
        const service = barber.services.find(s=>s.id===b.serviceId);
        const end = fromMin(toMin(data.start)+service.duration);
        if (isBlocked(barber,data.date,data.start,end) || bookedOverlap(db,b.barberId,data.date,data.start,end,b.id)) {
          return response(409,{error:"That time is not available"});
        }
        b.date=data.date; b.start=data.start; b.end=end;
      }
      await saveDb(db);
      return response(200,{booking:b});
    }

    if (action === "adminLogin" && event.httpMethod === "POST") {
      return response(isAdminPin(data.pin) ? 200 : 401, isAdminPin(data.pin) ? {ok:true} : {error:"Wrong PIN"});
    }

    if (action === "adminData" && event.httpMethod === "POST") {
      if (!isAdminPin(data.pin)) return response(401,{error:"Wrong PIN"});
      return response(200,{settings:db.settings,barbers:db.barbers.map(({pin, ...barber}) => barber),bookings:db.bookings,messages:db.messages});
    }

    if (action === "adminSaveSettings" && event.httpMethod === "POST") {
      if (!isAdminPin(data.pin)) return response(401,{error:"Wrong PIN"});
      const p = data.settings || {};
      db.settings.shopName = p.shopName || db.settings.shopName;
      db.settings.announcement = p.announcement ?? db.settings.announcement;
      db.settings.bookingLink = p.bookingLink ?? db.settings.bookingLink;
      db.settings.openHour = Number(p.openHour ?? db.settings.openHour);
      db.settings.closeHour = Number(p.closeHour ?? db.settings.closeHour);
      db.settings.slotMinutes = Number(p.slotMinutes ?? db.settings.slotMinutes);

      await saveDb(db);
      return response(200,{ok:true,settings:db.settings});
    }

    if (action === "adminAddBarber" && event.httpMethod === "POST") {
      if (!isAdminPin(data.pin)) return response(401,{error:"Wrong PIN"});
      if (typeof data.barberPin !== "string" || !data.barberPin.trim()) return response(400,{error:"A barber PIN is required"});
      const b = {
        id:uid("barber"), name:data.name||"New Barber", pin:data.barberPin,
        phone:data.phone||"", whatsapp:sanitizePhone(data.whatsapp||data.phone),
        bio:data.bio||"", photo:data.photo||"", active:true, services:[], blocked:[]
      };
      db.barbers.push(b);
      await saveDb(db);
      return response(200,{barber:{...b,pin:undefined}});
    }

    if (action === "adminDeleteBarber" && event.httpMethod === "POST") {
      if (!isAdminPin(data.pin)) return response(401,{error:"Wrong PIN"});
      db.barbers = db.barbers.filter(b=>b.id!==data.barberId);
      await saveDb(db);
      return response(200,{ok:true});
    }

    if (action === "adminBookingStatus" && event.httpMethod === "POST") {
      if (!isAdminPin(data.pin)) return response(401,{error:"Wrong PIN"});
      const b=db.bookings.find(x=>x.id===data.bookingId);
      if(!b) return response(404,{error:"Booking not found"});
      b.status=data.status;
      await saveDb(db);
      return response(200,{booking:b});
    }

    if (action === "barberLogin" && event.httpMethod === "POST") {
      const barber = db.barbers.find(b=>b.id===data.barberId && isBarberPin(b,data.pin) && b.active);
      if(!barber) return response(401,{error:"Wrong barber PIN"});
      return response(200,{ok:true,barber:{...barber,pin:undefined}});
    }

    if (action === "barberData" && event.httpMethod === "POST") {
      const barber = db.barbers.find(b=>b.id===data.barberId && isBarberPin(b,data.pin) && b.active);
      if(!barber) return response(401,{error:"Wrong barber PIN"});
      const bookings=db.bookings.filter(b=>b.barberId===barber.id);
      return response(200,{barber:{...barber,pin:undefined},bookings});
    }

    if (action === "barberProfile" && event.httpMethod === "POST") {
      const barber = db.barbers.find(b=>b.id===data.barberId && isBarberPin(b,data.pin) && b.active);
      if(!barber) return response(401,{error:"Wrong barber PIN"});
      barber.name=data.name||barber.name;
      barber.phone=data.phone??barber.phone;
      barber.whatsapp=sanitizePhone(data.whatsapp??barber.whatsapp);
      barber.bio=data.bio??barber.bio;
      if(data.newPin) barber.pin=String(data.newPin);
      await saveDb(db);
      return response(200,{ok:true});
    }

    if (action === "barberAddService" && event.httpMethod === "POST") {
      const barber = db.barbers.find(b=>b.id===data.barberId && isBarberPin(b,data.pin) && b.active);
      if(!barber) return response(401,{error:"Wrong barber PIN"});
      const s={id:uid("svc"),name:data.name||"Service",duration:Number(data.duration||30),price:Number(data.price||0)};
      barber.services.push(s);
      await saveDb(db);
      return response(200,{service:s});
    }

    if (action === "barberDeleteService" && event.httpMethod === "POST") {
      const barber = db.barbers.find(b=>b.id===data.barberId && isBarberPin(b,data.pin) && b.active);
      if(!barber) return response(401,{error:"Wrong barber PIN"});
      barber.services=barber.services.filter(s=>s.id!==data.serviceId);
      await saveDb(db);
      return response(200,{ok:true});
    }

    if (action === "barberBlock" && event.httpMethod === "POST") {
      const barber = db.barbers.find(b=>b.id===data.barberId && isBarberPin(b,data.pin) && b.active);
      if(!barber) return response(401,{error:"Wrong barber PIN"});
      barber.blocked.push({
        id:uid("blk"),date:data.date,allDay:!!data.allDay,
        start:data.start||"00:00",end:data.end||"23:59",reason:data.reason||"Unavailable"
      });
      await saveDb(db);
      return response(200,{ok:true});
    }

    if (action === "barberUnblock" && event.httpMethod === "POST") {
      const barber = db.barbers.find(b=>b.id===data.barberId && isBarberPin(b,data.pin) && b.active);
      if(!barber) return response(401,{error:"Wrong barber PIN"});
      barber.blocked=barber.blocked.filter(x=>x.id!==data.blockId);
      await saveDb(db);
      return response(200,{ok:true});
    }

    if (action === "barberBookingStatus" && event.httpMethod === "POST") {
      const barber = db.barbers.find(b=>b.id===data.barberId && isBarberPin(b,data.pin) && b.active);
      if(!barber) return response(401,{error:"Wrong barber PIN"});
      const booking=db.bookings.find(b=>b.id===data.bookingId && b.barberId===barber.id);
      if(!booking) return response(404,{error:"Booking not found"});
      booking.status=data.status;
      await saveDb(db);
      return response(200,{booking});
    }

    if (action === "queueMessage" && event.httpMethod === "POST") {
      const isAdmin = isAdminPin(data.adminPin);
      const barber = db.barbers.find(b=>b.id===data.barberId && isBarberPin(b,data.barberPin));
      if(!isAdmin && !barber) return response(401,{error:"Unauthorized"});
      const targets = db.bookings.filter(b=>{
        if(b.status==="cancelled") return false;
        if(data.date && b.date!==data.date) return false;
        if(barber && b.barberId!==barber.id) return false;
        if(data.bookingId && b.id!==data.bookingId) return false;
        return true;
      });
      for(const b of targets){
        db.messages.push({
          id:uid("msg"),bookingId:b.id,phone:b.phone,text:data.text||"",
          type:data.bookingId?"direct":"bulk",sent:false,createdAt:new Date().toISOString()
        });
      }
      await saveDb(db);
      return response(200,{ok:true,count:targets.length});
    }

    return response(404,{error:"Unknown action"});
  } catch (e) {
    console.error(e);
    return response(500,{error:e?.message || "Server error"});
  }
}
