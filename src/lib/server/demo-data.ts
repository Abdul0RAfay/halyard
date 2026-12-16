export const MARLOW_ARTICLES = [
  {
    title: "Booking a site survey",
    keywords: ["site survey", "book a survey", "survey"],
    body: "Surveys are booked two working days ahead, on Tuesday to Thursday mornings. Send the site address, who will meet the surveyor, and whether drawings already exist. The visit is 90 minutes. If the building needs an induction, say so in the same note.",
  },
  {
    title: "What the maintenance retainer covers",
    keywords: ["retainer", "maintenance", "included"],
    body: "The retainer covers one scheduled visit a month, lamp and furniture faults reported in writing, and a written note after each visit. It does not cover weekend call-outs, new furniture, or work above 3 metres. Those are quoted separately.",
  },
  {
    title: "Changing the invoice contact",
    keywords: ["invoice contact", "billing email", "accounts payable"],
    body: "Email the new billing address and the legal name on the account. The next invoice uses the new contact. Invoices already sent stay with the old address until accounts payable confirms they have been redirected.",
  },
  {
    title: "How long a fit-out usually takes",
    keywords: ["how long", "programme", "weeks"],
    body: "A single floor for 30 to 50 people is typically six to nine weeks after drawings are signed: two weeks of procurement, then the site work. Add a week if the landlord requires a noisy-work window.",
  },
  {
    title: "Access before a survey",
    keywords: ["access", "induction", "keys"],
    body: "The surveyor needs a named host on site, not a key left at reception. If the building wants an induction, book it for the same morning. Basement plant rooms are only visited when the host has the plant-room key.",
  },
  {
    title: "Asking for a revised proposal",
    keywords: ["revised proposal", "revise the quote", "requote"],
    body: "Reply with what changed: headcount, rooms, or the date you need to move. A revision of an open quote is sent within two working days. If the quote is older than 60 days it is rewritten, not revised.",
  },
  {
    title: "After-hours call-out",
    keywords: ["after hours", "after-hours", "weekend"],
    body: "Call-outs outside 08:00–18:00 Saturday to Thursday are not in the retainer. The duty number is on the last visit note. There is a four-hour minimum. If it can wait until the next working morning, write instead of calling.",
  },
  {
    title: "Sending drawings before the first meeting",
    keywords: ["drawings", "dwg", "pdf plans"],
    body: "PDF plans are enough for a first meeting. DWG files help if you already want a marked-up option. Send them the day before. Photographs of the existing floor are useful when the plans are more than a year old.",
  },
];

export const EMAIL_RULES = [
  { category: "Support", priority: "normal" as const, keywords: ["site survey", "survey", "retainer", "call-out", "access", "drawings"] },
  { category: "Sales", priority: "normal" as const, keywords: ["quote", "proposal", "fit-out", "pricing", "tender", "desks"] },
  { category: "Billing", priority: "high" as const, keywords: ["invoice", "remittance", "overdue", "payment", "po number"] },
];

export type LeadSeed = {
  name: string;
  email: string;
  company: string;
  phone: string;
  source: string;
  stage: "New" | "Contacted" | "Qualified" | "Won" | "Lost";
  message: string;
  daysAgo: number;
  owner: "operator" | "owner";
};

export const MARLOW_LEADS: LeadSeed[] = [
  { name: "Imran Bashir", email: "imran.bashir@northline.example", company: "Northline Logistics", phone: "+92 21 3588 0144", source: "lead-form", stage: "Qualified", message: "Korangi warehouse office, about 40 desks and a small mezzanine for the shift leads. We can do a survey Thursday morning.", daysAgo: 2, owner: "operator" },
  { name: "Claire Pemberton", email: "claire.pemberton@harrowmoss.example", company: "Harrow & Moss", phone: "+92 21 3566 2201", source: "referral", stage: "Contacted", message: "Three meeting rooms off the partners' corridor. The current rooms echo. We want a survey before we talk about joinery.", daysAgo: 4, owner: "owner" },
  { name: "Dr Nadia Farooq", email: "nadia.farooq@plover.example", company: "Plover Street Dental", phone: "+92 21 3584 7710", source: "lead-form", stage: "New", message: "Reception and two surgeries. Work has to be after 8pm or on Friday. Please don't quote daytime access.", daysAgo: 1, owner: "operator" },
  { name: "Omar Daud", email: "omar.daud@kestrelfreight.example", company: "Kestrel Freight", phone: "+92 21 3501 8842", source: "email", stage: "New", message: "Bonded warehouse on Mai Kolachi. Need a survey for a 12-person office inside the cage line.", daysAgo: 0, owner: "operator" },
  { name: "Laila Merchant", email: "laila.merchant@beaconcourt.example", company: "Beacon Court Hotels", phone: "+92 21 3583 0900", source: "contact", stage: "Qualified", message: "Staff changing rooms at two properties, Clifton and Sea View. Same drawing, two sites. Budget is already with the owner.", daysAgo: 6, owner: "owner" },
  { name: "Yusuf Rahim", email: "yusuf.rahim@sindhtextile.example", company: "Sindh Textile Exchange", phone: "+92 21 3241 1180", source: "referral", stage: "Won", message: "Monthly retainer for the exchange floor and the small office above it. Contract signed 2 December.", daysAgo: 12, owner: "owner" },
  { name: "Hannah Iqbal", email: "hannah.iqbal@greywater.example", company: "Greywater Labs", phone: "", source: "lead-form", stage: "Contacted", message: "Lab benches along the north wall and a write-up room for six. We have PDF plans from 2024.", daysAgo: 5, owner: "operator" },
  { name: "Rustom Batliwala", email: "r.batliwala@oldclifton.example", company: "Old Clifton Family Office", phone: "+92 21 3582 4419", source: "referral", stage: "Qualified", message: "Quiet office for six, plus one room that can be closed for calls. No hot-desking. They asked twice about acoustic seals.", daysAgo: 8, owner: "owner" },
  { name: "Elena Voss", email: "elena.voss@paperkite.example", company: "Paperkite Studio", phone: "+92 21 3587 6621", source: "lead-form", stage: "New", message: "Studio move in June. 22 people, one large table, two edit rooms. Timeline matters more than the finish.", daysAgo: 1, owner: "operator" },
  { name: "Shahid Ali", email: "shahid.ali@metrobus.example", company: "Metrobus Contractors", phone: "+92 21 3491 2304", source: "lead-form", stage: "Lost", message: "Temporary site cabins for a four-month job. They went with a cabin hire firm. Left the door open if the job overruns.", daysAgo: 11, owner: "operator" },
  { name: "Farah Jameel", email: "farah.jameel@recordsroom.example", company: "Liaquat Admin Offices", phone: "+92 21 3492 7781", source: "contact", stage: "Contacted", message: "Records room shelving, not clinical space. Aisles are tight. They want a drawing before anyone visits the stacks.", daysAgo: 7, owner: "operator" },
  { name: "Bilal Haider", email: "bilal.haider@saltrange.example", company: "Salt Range Foods", phone: "+92 42 3576 1188", source: "lead-form", stage: "New", message: "Production office in Lahore, next to the packing hall. About 15 desks and a sample room. Noise is the actual problem.", daysAgo: 3, owner: "operator" },
  { name: "Nadine Pereira", email: "nadine.pereira@qamar.example", company: "Qamar Insurance", phone: "+92 21 3561 9090", source: "email", stage: "Qualified", message: "Call-floor screens for 36 seats. They have a quote from a furniture dealer and want a second look at the acoustic part only.", daysAgo: 9, owner: "owner" },
  { name: "Tariq Noor", email: "tariq.noor@ivsfacilities.example", company: "IVS Facilities", phone: "+92 21 3586 4410", source: "referral", stage: "Contacted", message: "Workshop ventilation and a lockable store for timber. Not a classroom project. The workshop lead is away until Monday.", daysAgo: 6, owner: "operator" },
  { name: "Sohail Mirza", email: "sohail.mirza@falconground.example", company: "Falcon Ground Handling", phone: "+92 21 9907 2140", source: "lead-form", stage: "New", message: "Crew rest room airside-adjacent, 8 bunks and a small desk. Security pass required. Survey only with their shift supervisor.", daysAgo: 0, owner: "operator" },
  { name: "Anjum Reza", email: "anjum.reza@brightmilk.example", company: "Brightmilk Dairy", phone: "+92 42 3661 2044", source: "contact", stage: "Won", message: "Admin block in Lahore. Contract signed, first fix starts 5 January. Finance contact is Ruth's counterpart at their plant.", daysAgo: 13, owner: "owner" },
  { name: "Dr Sana Warsi", email: "sana.warsi@nnclinics.example", company: "North Nazimabad Clinic Group", phone: "+92 21 3664 1182", source: "lead-form", stage: "Qualified", message: "Three small sites on one retainer. Reception desks only, no clinical fit-out. They want one invoice per month.", daysAgo: 10, owner: "owner" },
  { name: "Joseph Pinto", email: "joseph.pinto@harbourline.example", company: "Harbourline Customs Brokers", phone: "", source: "lead-form", stage: "Lost", message: "Eight-person office. They chose a cheaper joiner. Polite about it. Do not chase.", daysAgo: 14, owner: "operator" },
  { name: "Adele Fontaine", email: "adele.fontaine@marbleandrye.example", company: "Marble & Rye", phone: "+92 21 3583 5512", source: "referral", stage: "Contacted", message: "Office above the kitchen at the Boat Basin site. Grease and noise. They asked whether a mezzanine desk is even sensible.", daysAgo: 4, owner: "operator" },
  { name: "Pauline D'Souza", email: "pauline.dsouza@kgsfacilities.example", company: "KGS Facilities Office", phone: "+92 21 3563 4400", source: "email", stage: "New", message: "Summer works window, staff room and a small meeting room. No work during term time. Drawings to follow.", daysAgo: 2, owner: "owner" },
  { name: "Kamran Siddiqui", email: "kamran.siddiqui@trainingwing.example", company: "PARCO Training Wing", phone: "+92 21 3509 6601", source: "lead-form", stage: "Contacted", message: "Classroom refit for 24, plus a store. They have a tender date of 20 January and want the survey this week.", daysAgo: 5, owner: "operator" },
  { name: "Hina Dar", email: "hina.dar@lotusmicro.example", company: "Lotus Microfinance", phone: "+92 21 3246 7788", source: "contact", stage: "Qualified", message: "A branch fit-out they can repeat at four branches. First one is Gulshan. They care about a template, not a one-off.", daysAgo: 8, owner: "owner" },
  { name: "Tom Lindqvist", email: "tom.lindqvist@desertair.example", company: "Desert Air Charter", phone: "+92 21 3490 7721", source: "lead-form", stage: "New", message: "Small hangar office, six desks, one room for the duty roster. Dust is constant. They asked about wipe-down surfaces.", daysAgo: 1, owner: "operator" },
  { name: "Waqas Rehman", email: "waqas.rehman@rehmansons.example", company: "Rehman & Sons Printers", phone: "+92 21 3256 0914", source: "referral", stage: "Contacted", message: "Mezzanine storage over the press hall and a supervisor's desk. The mezzanine already exists. Load is the question.", daysAgo: 9, owner: "operator" },
  { name: "Nargis Alam", email: "nargis.alam@facultyhousing.example", company: "City Faculty Housing", phone: "+92 21 3568 2204", source: "lead-form", stage: "Won", message: "Common room and warden's office. Signed last month. Snagging list is still open, two door closers and a blind.", daysAgo: 14, owner: "owner" },
];

export const CEDAR_LEADS: LeadSeed[] = [
  { name: "Marisol Vega", email: "marisol.vega@creekview.example", company: "Creekview Apartments", phone: "+1 312 555 0144", source: "lead-form", stage: "New", message: "Building 2 furnace is short-cycling. Tenants on floors 3 and 4. Need someone this week, not a quote for a full replacement yet.", daysAgo: 1, owner: "owner" },
  { name: "Greg Polanski", email: "greg.polanski@polanski.example", company: "Polanski Family", phone: "+1 773 555 0190", source: "lead-form", stage: "Contacted", message: "Water heater leaked into the utility closet. Already shut the valve. Wants a like-for-like replacement, 50 gallon.", daysAgo: 3, owner: "owner" },
  { name: "Imani Brooks", email: "imani.brooks@southloopdental.example", company: "South Loop Dental", phone: "+1 312 555 0172", source: "contact", stage: "Qualified", message: "Suction line gurgles in operatory 2. They can only take a technician before 8am.", daysAgo: 6, owner: "owner" },
  { name: "Helen Cho", email: "helen.cho@loganwindows.example", company: "Logan Windows", phone: "", source: "lead-form", stage: "Lost", message: "Asked for a maintenance plan on three shop units. Went with the landlord's contractor. Do not follow up.", daysAgo: 12, owner: "owner" },
];

export const MARLOW_THREADS = [
  { name: "Claire Pemberton", email: "claire.pemberton@harrowmoss.example", subject: "Survey for the partners' corridor", status: "Waiting", intent: "Booking a site survey", tags: ["survey"], daysAgo: 3, messages: [
    { author: "customer" as const, body: "Can we book a site survey next Tuesday for the boardroom on the third floor? The host will be the receptionist, Amina." },
    { author: "bot" as const, body: "Hello Claire,\n\nThis sounds like “Booking a site survey”.\n\nSurveys are booked two working days ahead, on Tuesday to Thursday mornings.\n\nHarrow's note is with Sami." },
  ]},
  { name: "Yusuf Rahim", email: "yusuf.rahim@sindhtextile.example", subject: "Retainer visit moved", status: "Resolved", intent: "What the maintenance retainer covers", tags: ["retainer"], daysAgo: 6, messages: [
    { author: "customer" as const, body: "Can the retainer visit move from the 18th to the 20th? The floor is closed for a membership meeting." },
    { author: "operator" as const, body: "20th is fine. Same scope: lamps, the loose chair in bay 4, and the written note afterwards." },
  ]},
  { name: "Nadine Pereira", email: "nadine.pereira@qamar.example", subject: "Invoice contact for the screens", status: "Open", intent: "Changing the invoice contact", tags: ["billing"], daysAgo: 2, messages: [
    { author: "customer" as const, body: "Please change the invoice contact to accounts payable, ap@qamar.example. The legal name stays Qamar Insurance Ltd." },
  ]},
  { name: "Hannah Iqbal", email: "hannah.iqbal@greywater.example", subject: "Drawings for the lab", status: "Waiting", intent: "Sending drawings before the first meeting", tags: ["drawings"], daysAgo: 4, messages: [
    { author: "customer" as const, body: "Attaching PDF plans. The DWG is with the landlord and they are slow. Is PDF enough for Tuesday?" },
    { author: "bot" as const, body: "PDF plans are enough for a first meeting. DWG files help if you already want a marked-up option." },
  ]},
  { name: "Shahid Ali", email: "shahid.ali@metrobus.example", subject: "Cabin hire, not a fit-out", status: "Resolved", intent: "General question", tags: ["lost"], daysAgo: 11, messages: [
    { author: "customer" as const, body: "We only need cabins for four months. Are you the right people?" },
    { author: "operator" as const, body: "Not for hire cabins. If the job overruns and you need a small fixed office, write again." },
  ]},
  { name: "Laila Merchant", email: "laila.merchant@beaconcourt.example", subject: "Two changing rooms, one drawing", status: "Open", intent: "How long a fit-out usually takes", tags: ["programme"], daysAgo: 5, messages: [
    { author: "customer" as const, body: "If both hotels use the same drawing, how many weeks should I tell the GM? We cannot close both staff rooms in the same week." },
  ]},
  { name: "Rustom Batliwala", email: "r.batliwala@oldclifton.example", subject: "Acoustic seals", status: "Waiting", intent: "Asking for a revised proposal", tags: ["quote"], daysAgo: 1, messages: [
    { author: "customer" as const, body: "Please revise the quote to add acoustic seals on the call room. Headcount is still six." },
    { author: "operator" as const, body: "Revision goes out tomorrow. The rest of the quote stays as sent on the 8th." },
  ]},
  { name: "Farah Jameel", email: "farah.jameel@recordsroom.example", subject: "Aisles in the records room", status: "Open", intent: "Access before a survey", tags: ["access"], daysAgo: 7, messages: [
    { author: "customer" as const, body: "The stacks are locked. Who needs to be there for access, and do you need the plant-room key as well?" },
  ]},
  { name: "Sohail Mirza", email: "sohail.mirza@falconground.example", subject: "Airside rest room", status: "Open", intent: "Access before a survey", tags: ["access"], daysAgo: 0, messages: [
    { author: "customer" as const, body: "Survey only with the shift supervisor. Passes are issued at the gate, not in advance. Is that workable?" },
  ]},
  { name: "Anjum Reza", email: "anjum.reza@brightmilk.example", subject: "First fix date", status: "Resolved", intent: "How long a fit-out usually takes", tags: ["programme"], daysAgo: 9, messages: [
    { author: "customer" as const, body: "Confirming first fix on 5 January. The plant will be on a skeleton crew that week." },
    { author: "operator" as const, body: "5 January is in the programme. We'll send the names for the gate list on the 28th." },
  ]},
  { name: "Hina Dar", email: "hina.dar@lotusmicro.example", subject: "Branch template", status: "Waiting", intent: "Asking for a revised proposal", tags: ["quote"], daysAgo: 8, messages: [
    { author: "customer" as const, body: "Can the Gulshan drawing be the template for the other three branches, or does each one need its own survey?" },
    { author: "operator" as const, body: "Gulshan can be the template. The other three need a half-day measure, not a full redesign." },
  ]},
  { name: "Waqas Rehman", email: "waqas.rehman@rehmansons.example", subject: "Mezzanine load", status: "Open", intent: "General question", tags: ["structure"], daysAgo: 9, messages: [
    { author: "customer" as const, body: "The mezzanine is already there. We want to know if it can take paper pallets, not people. Who looks at that?" },
  ]},
  { name: "Elena Voss", email: "elena.voss@paperkite.example", subject: "June move", status: "Open", intent: "How long a fit-out usually takes", tags: ["programme"], daysAgo: 1, messages: [
    { author: "customer" as const, body: "If we sign in January, is a June move realistic for 22 people and two edit rooms?" },
  ]},
  { name: "Kamran Siddiqui", email: "kamran.siddiqui@trainingwing.example", subject: "Tender date 20 January", status: "Open", intent: "Booking a site survey", tags: ["survey"], daysAgo: 5, messages: [
    { author: "customer" as const, body: "We need the survey this week if the tender is going out on the 20th. Classroom for 24 plus a store." },
  ]},
  { name: "Pauline D'Souza", email: "pauline.dsouza@kgsfacilities.example", subject: "Summer works only", status: "Waiting", intent: "How long a fit-out usually takes", tags: ["programme"], daysAgo: 2, messages: [
    { author: "customer" as const, body: "No work during term. Summer window is 15 June to 10 August. Is the staff room possible inside that?" },
    { author: "bot" as const, body: "A single room of that size fits the window if drawings are signed by the end of April." },
  ]},
  { name: "Bilal Haider", email: "bilal.haider@saltrange.example", subject: "Noise from the packing hall", status: "Open", intent: "General question", tags: ["acoustic"], daysAgo: 3, messages: [
    { author: "customer" as const, body: "The office shares a wall with the packing hall. Is this an acoustic job or do we move the office?" },
  ]},
  { name: "Dr Sana Warsi", email: "sana.warsi@nnclinics.example", subject: "One invoice for three sites", status: "Resolved", intent: "Changing the invoice contact", tags: ["billing"], daysAgo: 10, messages: [
    { author: "customer" as const, body: "Please invoice the group, not the three sites. Contact is accounts@nnclinics.example." },
    { author: "operator" as const, body: "Noted. One invoice a month, three lines. Next one goes to that address." },
  ]},
  { name: "Tom Lindqvist", email: "tom.lindqvist@desertair.example", subject: "Dust in the hangar office", status: "Open", intent: "General question", tags: ["surfaces"], daysAgo: 1, messages: [
    { author: "customer" as const, body: "Whatever you specify has to wipe down. The hangar door is open most of the day." },
  ]},
  { name: "Adele Fontaine", email: "adele.fontaine@marbleandrye.example", subject: "Office over the kitchen", status: "Waiting", intent: "General question", tags: ["survey"], daysAgo: 4, messages: [
    { author: "customer" as const, body: "Come at 3pm when service is quiet. I want an honest view on whether the mezzanine desk is a bad idea." },
    { author: "operator" as const, body: "Thursday 3pm is booked. I'll say on site if the mezzanine is worth drawing." },
  ]},
  { name: "Joseph Pinto", email: "joseph.pinto@harbourline.example", subject: "Going with someone else", status: "Resolved", intent: "General question", tags: ["lost"], daysAgo: 14, messages: [
    { author: "customer" as const, body: "We've appointed a joiner. Thank you for the survey time." },
    { author: "operator" as const, body: "Understood. The survey note is closed." },
  ]},
];

export const MARLOW_EMAILS = [
  ["accounts@kestrelfreight.example", "Invoice 4412 is overdue", "Remittance for invoice 4412 has not arrived. Our accounts close Friday. Please send a copy.", "Billing", "high"],
  ["ap@qamar.example", "PO number for the acoustic screens", "PO 88311 is raised. Please put it on the next invoice and send the PDF to ap@qamar.example.", "Billing", "high"],
  ["omar.daud@kestrelfreight.example", "Quote for a warehouse fit-out", "Please send a quote for the fit-out of the bonded warehouse office, 12 desks inside the cage line.", "Sales", "normal"],
  ["elena.voss@paperkite.example", "Pricing for the June studio", "We need pricing for 22 desks, two edit rooms, and a move in the first week of June.", "Sales", "normal"],
  ["nadia.farooq@plover.example", "Site survey after hours", "We need to book a site survey after 8pm. Daytime access is not possible.", "Support", "normal"],
  ["farah.jameel@recordsroom.example", "Access to the stacks", "What access do you need for the survey? The stacks stay locked and the key is with the clerk.", "Support", "normal"],
  ["news@harbourbulletins.example", "Friday lunch menu", "This week's canteen menu is attached. Unsubscribe at the bottom if you must.", "Other", "low"],
  ["events@deskexpo.example", "Webinar: future of workplaces", "Join our webinar on Tuesday. There is a discount code for early registration.", "Other", "low"],
  ["billing@beaconcourt.example", "Payment for visit note 19", "Payment for visit note 19 left our bank on Monday. Please confirm it matches invoice 4388.", "Billing", "normal"],
  ["hannah.iqbal@greywater.example", "Drawings attached", "PDF plans attached for the lab. We don't have DWG yet. Is that enough to hold Tuesday?", "Support", "normal"],
  ["laila.merchant@beaconcourt.example", "Tender for two staff rooms", "Please proposal the two changing rooms as one tender with two site addresses.", "Sales", "normal"],
  ["r.batliwala@oldclifton.example", "Revise the quote", "Please revise the quote: add seals on the call room. Headcount unchanged.", "Sales", "normal"],
  ["yusuf.rahim@sindhtextile.example", "Retainer visit", "The retainer visit can't be on the 18th. The floor is closed. What does the retainer actually include if we skip a month?", "Support", "normal"],
  ["shahid.ali@metrobus.example", "Unsubscribe from updates", "Please unsubscribe this address. The cabin enquiry is closed.", "Other", "low"],
  ["anjum.reza@brightmilk.example", "Invoice 4402 remittance", "Remittance advice for invoice 4402 is attached. The short payment is the withholding tax.", "Billing", "high"],
  ["kamran.siddiqui@trainingwing.example", "Survey before the tender", "Can you survey the classroom this week? The tender goes out on 20 January.", "Support", "normal"],
  ["hina.dar@lotusmicro.example", "Quote for four branches", "We want a quote that can be repeated. Gulshan first, then three more. Pricing should separate the template from the measure.", "Sales", "normal"],
  ["pauline.dsouza@kgsfacilities.example", "Summer works window", "No access during term. Can you work inside 15 June to 10 August?", "Support", "normal"],
  ["tom.lindqvist@desertair.example", "Desks for the hangar office", "Quote for six desks that wipe down. The hangar door is open all day.", "Sales", "normal"],
  ["waqas.rehman@rehmansons.example", "PO number 2291", "PO number 2291 covers the supervisor desk only, not the mezzanine. Please split the invoice.", "Billing", "high"],
  ["adele.fontaine@marbleandrye.example", "Thursday site survey", "Confirming Thursday for a site survey. Come at 3pm, service is quiet then.", "Support", "normal"],
  ["sana.warsi@nnclinics.example", "Monthly retainer invoice", "Please keep the three sites on one invoice. Last month's payment left today.", "Billing", "normal"],
  ["imran.bashir@northline.example", "40 desks, Korangi", "Following the form: we need a proposal for about 40 desks and the mezzanine. Survey Thursday if you can.", "Sales", "normal"],
  ["claire.pemberton@harrowmoss.example", "Drawings of the corridor", "I can send PDF plans of the partners' corridor tonight. No DWG.", "Support", "normal"],
  ["joseph.pinto@harbourline.example", "Newsletter you didn't ask for", "Our annual brochure is attached. No action needed.", "Other", "low"],
  ["bilal.haider@saltrange.example", "Proposal for the Lahore office", "Please send a proposal for the production office. Noise from the hall is the brief.", "Sales", "normal"],
  ["nargis.alam@facultyhousing.example", "Snagging still open", "Two door closers and a blind are still open from the snagging list. Not a new invoice, the original job.", "Support", "normal"],
  ["ap@brightmilk.example", "Overdue note on 4390", "Invoice 4390 shows overdue on our side but we paid it. Please check before the statement run.", "Billing", "high"],
  ["studio@paperkite.example", "Random lookbook", "Our spring lookbook, in case your team likes chairs.", "Other", "low"],
  ["sohail.mirza@falconground.example", "Access for the surveyor", "The surveyor must collect a pass at the gate. There is no other access.", "Support", "normal"],
] as const;

export const OUTBOX_SEED = [
  { to: "owner@marlowfinch.demo", subject: "New lead: Imran Bashir", kind: "lead-notification", body: "Imran Bashir at Northline Logistics wrote about the Korangi warehouse office, about 40 desks.\n\nScore 80. Stage Qualified." },
  { to: "owner@marlowfinch.demo", subject: "New lead: Elena Voss", kind: "lead-notification", body: "Elena Voss at Paperkite Studio wrote about a June move for 22 people.\n\nScore 70. Stage New." },
  { to: "claire.pemberton@harrowmoss.example", subject: "Re: your message", kind: "support-reply", body: "Hello Claire,\n\nThis sounds like “Booking a site survey”.\n\nSurveys are booked two working days ahead, on Tuesday to Thursday mornings. Send the site address and who will meet the surveyor.\n\nMarlow & Finch" },
  { to: "operator@marlowfinch.demo", subject: "A support conversation needs a person", kind: "support-escalation", body: "Nadine Pereira wrote about changing an invoice contact. The article match was not strong enough to reply on its own." },
  { to: "owner@marlowfinch.demo", subject: "Billing email: Invoice 4412 is overdue", kind: "billing-alert", body: "From accounts@kestrelfreight.example\n\nRemittance for invoice 4412 has not arrived." },
  { to: "owner@marlowfinch.demo", subject: "Weekly operations summary", kind: "report", body: "6 new leads. 4 conversations opened, 2 of them still waiting, 1 resolved. 11 emails processed. 18 runs succeeded, 2 failed, 0 skipped." },
  { to: "owner@marlowfinch.demo", subject: "New lead: Sohail Mirza", kind: "lead-notification", body: "Sohail Mirza at Falcon Ground Handling asked for a survey of the crew rest room. A pass is required." },
  { to: "hannah.iqbal@greywater.example", subject: "Re: your message", kind: "support-reply", body: "Hello Hannah,\n\nPDF plans are enough for a first meeting. Send them the day before.\n\nMarlow & Finch" },
];
