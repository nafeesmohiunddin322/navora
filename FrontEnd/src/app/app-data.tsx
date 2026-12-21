import React from "react";
import { Wifi, Zap, Coffee } from "lucide-react";
import { BusIcon, TrainIcon, FerryIcon } from "@/app/app-icons";
import { Plane } from "lucide-react";
import type {
  BusResult, TrainResult, FlightResult, LaunchResult,
  TripRecord, TripMode, TripStatus, LaunchCabinClass
} from "@/app/app-types";

export const BUS_RESULTS: BusResult[] = [
  { id:"r1", operator:"Green Line",      type:"AC",          departure:"07:00", arrival:"14:15", duration:"7h 15m", price:480, seatsLeft:12, rating:4.8, amenities:["WiFi","Charging","AC"],         color:"#15803d", express:true  },
  { id:"r2", operator:"Hanif Enterprise",type:"AC",          departure:"08:30", arrival:"15:45", duration:"7h 15m", price:450, seatsLeft:3,  rating:4.6, amenities:["AC","Charging"],                color:"#1d4ed8", express:false },
  { id:"r3", operator:"Shyamoli NR",     type:"AC Sleeper",  departure:"09:00", arrival:"16:00", duration:"7h 0m",  price:650, seatsLeft:24, rating:4.9, amenities:["WiFi","AC","Charging","Snacks"],color:"#7c3aed", express:true  },
  { id:"r4", operator:"BRTC",            type:"Non-AC",      departure:"10:30", arrival:"17:45", duration:"7h 15m", price:280, seatsLeft:0,  rating:4.1, amenities:[],                               color:"#b45309", express:false },
  { id:"r5", operator:"National Travels",type:"Semi-Sleeper",departure:"21:00", arrival:"04:15", duration:"7h 15m", price:520, seatsLeft:8,  rating:4.5, amenities:["AC","Charging"],                color:"#be123c", express:false },
  { id:"r6", operator:"SR Travels",      type:"AC",          departure:"22:30", arrival:"05:45", duration:"7h 15m", price:420, seatsLeft:16, rating:4.3, amenities:["WiFi","AC"],                    color:"#0e7490", express:false },
];

export const amenityIcon: Record<string,React.ReactNode> = {
  WiFi:<Wifi className="w-3 h-3"/>, Charging:<Zap className="w-3 h-3"/>, Snacks:<Coffee className="w-3 h-3"/>, AC:<span className="text-[9px] font-black">AC</span>
};

export const FLIGHT_RESULTS: FlightResult[] = [
  { id:"f1", airline:"Biman Bangladesh Airlines", airlineCode:"BG", flightNumber:"BG 701", fromCity:"Dhaka", fromCode:"DAC", fromAirport:"Hazrat Shahjalal Intl", toCity:"Chittagong", toCode:"CGP", toAirport:"Shah Amanat Intl", departure:"07:00", arrival:"08:05", duration:"1h 05m", aircraft:"Boeing 737-800", stops:0, color:"#0066B3", logoLetter:"B",
    cabins:[{id:"economy",label:"Economy",price:3200,seatsLeft:24,baggage:"20kg",refundable:true},{id:"business",label:"Business",price:9800,seatsLeft:4,baggage:"40kg",refundable:true}] },
  { id:"f2", airline:"US-Bangla Airlines", airlineCode:"BS", flightNumber:"BS 141", fromCity:"Dhaka", fromCode:"DAC", fromAirport:"Hazrat Shahjalal Intl", toCity:"Chittagong", toCode:"CGP", toAirport:"Shah Amanat Intl", departure:"09:30", arrival:"10:35", duration:"1h 05m", aircraft:"ATR 72-600", stops:0, color:"#C41E3A", logoLetter:"U",
    cabins:[{id:"economy",label:"Economy",price:2800,seatsLeft:8,baggage:"20kg",refundable:false},{id:"business",label:"Business",price:7500,seatsLeft:0,baggage:"40kg",refundable:true}] },
  { id:"f3", airline:"NovoAir", airlineCode:"VQ", flightNumber:"VQ 821", fromCity:"Dhaka", fromCode:"DAC", fromAirport:"Hazrat Shahjalal Intl", toCity:"Chittagong", toCode:"CGP", toAirport:"Shah Amanat Intl", departure:"13:00", arrival:"14:10", duration:"1h 10m", aircraft:"ATR 72-500", stops:0, color:"#1565C0", logoLetter:"N",
    cabins:[{id:"economy",label:"Economy",price:2600,seatsLeft:0,baggage:"15kg",refundable:false}] },
  { id:"f4", airline:"Biman Bangladesh Airlines", airlineCode:"BG", flightNumber:"BG 601", fromCity:"Dhaka", fromCode:"DAC", fromAirport:"Hazrat Shahjalal Intl", toCity:"Sylhet", toCode:"ZYL", toAirport:"Osmani Intl", departure:"08:00", arrival:"09:00", duration:"1h 00m", aircraft:"De Havilland Dash 8", stops:0, color:"#0066B3", logoLetter:"B",
    cabins:[{id:"economy",label:"Economy",price:3800,seatsLeft:16,baggage:"20kg",refundable:true},{id:"business",label:"Business",price:11000,seatsLeft:2,baggage:"40kg",refundable:true}] },
  { id:"f5", airline:"Air Astra", airlineCode:"KY", flightNumber:"KY 211", fromCity:"Dhaka", fromCode:"DAC", fromAirport:"Hazrat Shahjalal Intl", toCity:"Sylhet", toCode:"ZYL", toAirport:"Osmani Intl", departure:"11:30", arrival:"12:35", duration:"1h 05m", aircraft:"ATR 72-600", stops:0, color:"#00838F", logoLetter:"A",
    cabins:[{id:"economy",label:"Economy",price:3500,seatsLeft:32,baggage:"20kg",refundable:true}] },
  { id:"f6", airline:"US-Bangla Airlines", airlineCode:"BS", flightNumber:"BS 271", fromCity:"Dhaka", fromCode:"DAC", fromAirport:"Hazrat Shahjalal Intl", toCity:"Cox's Bazar", toCode:"CXB", toAirport:"Cox's Bazar Airport", departure:"10:00", arrival:"11:05", duration:"1h 05m", aircraft:"Boeing 737-800", stops:0, color:"#C41E3A", logoLetter:"U",
    cabins:[{id:"economy",label:"Economy",price:4200,seatsLeft:5,baggage:"20kg",refundable:false},{id:"business",label:"Business",price:13000,seatsLeft:3,baggage:"40kg",refundable:true}] },
];

export const IATA: Record<string,string> = { DAC:"Dhaka",CGP:"Chittagong",ZYL:"Sylhet",CXB:"Cox's Bazar",JSR:"Jessore" };

export const LAUNCH_CABIN_DEFS: Record<LaunchCabinClass["id"], { icon: React.ReactNode; gradient: string }> = {
  deck:   { icon: React.createElement("svg", {className:"w-5 h-5", viewBox:"0 0 24 24", fill:"none", stroke:"currentColor", strokeWidth:"1.8", strokeLinecap:"round", strokeLinejoin:"round"}, React.createElement("path", {d:"M9.59 4.59A2 2 0 1 1 11 8H2m10.59 11.41A2 2 0 1 0 14 16H2m15.73-8.27A2.5 2.5 0 1 1 19.5 12H2"})), gradient:"from-sky-50 to-blue-50"   },
  single: { icon: React.createElement("svg", {className:"w-5 h-5", viewBox:"0 0 24 24", fill:"none", stroke:"currentColor", strokeWidth:"1.8", strokeLinecap:"round", strokeLinejoin:"round"}, React.createElement("path", {d:"M2 4v16"}), React.createElement("path", {d:"M2 8h18a2 2 0 0 1 2 2v10"}), React.createElement("path", {d:"M2 17h20"}), React.createElement("path", {d:"M6 8v9"})), gradient:"from-violet-50 to-indigo-50" },
  double: { icon: React.createElement("svg", {className:"w-5 h-5", viewBox:"0 0 24 24", fill:"none", stroke:"currentColor", strokeWidth:"1.8", strokeLinecap:"round", strokeLinejoin:"round"}, React.createElement("path", {d:"M2 4v16"}), React.createElement("path", {d:"M2 8h18a2 2 0 0 1 2 2v10"}), React.createElement("path", {d:"M2 17h20"}), React.createElement("path", {d:"M6 8v9"}), React.createElement("path", {d:"M12 8v9"})), gradient:"from-emerald-50 to-teal-50" },
  vip:    { icon: React.createElement("svg", {className:"w-5 h-5", viewBox:"0 0 24 24", fill:"none", stroke:"currentColor", strokeWidth:"1.8", strokeLinecap:"round", strokeLinejoin:"round"}, React.createElement("path", {d:"m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14"})), gradient:"from-amber-50 to-orange-50" },
};

export const LAUNCH_RESULTS: LaunchResult[] = [
  { id:"l1", name:"MV Kirtankhola-1", operator:"BIWTC", fromGhat:"Sadarghat (Dhaka)", toGhat:"Barishal Ghat", departure:"18:00", arrival:"05:00", duration:"11h 00m", days:"Daily", color:"#1565C0", logoLetter:"B",
    classes:[
      { id:"deck",   label:"Deck",         labelBn:"ডেক",            description:"Open-air deck seating. Shared benches on the main deck with river views.",                             pricePerUnit:120,  unitLabel:"per person", capacity:200, available:84,  amenities:["Open air","River view"],                   color:"#0284c7" },
      { id:"single", label:"Single Cabin", labelBn:"এক বার্থ কেবিন", description:"Compact private cabin with one berth, a porthole window, fan and bedding included.",                pricePerUnit:650,  unitLabel:"per cabin",  capacity:28,  available:12,  amenities:["Fan","Bedding","Porthole","Lock"],          color:"#7c3aed" },
      { id:"double", label:"Double Cabin", labelBn:"দুই বার্থ কেবিন", description:"Spacious cabin with two berths, suitable for couples or pairs. Fan, bedding and storage.",         pricePerUnit:1100, unitLabel:"per cabin",  capacity:16,  available:7,   amenities:["Fan","2 Berths","Bedding","Porthole","Lock"],color:"#0e7490" },
      { id:"vip",    label:"VIP Cabin",    labelBn:"ভিআইপি কেবিন",   description:"Premium AC cabin on the upper deck. Private bathroom, TV, room service and river-facing window.", pricePerUnit:2800, unitLabel:"per cabin",  capacity:6,   available:2,   amenities:["AC","TV","En-suite","Room service","Upper deck"],color:"#b45309" },
    ]},
  { id:"l2", name:"MV Sundarban-9", operator:"Sundarban Launch", fromGhat:"Sadarghat (Dhaka)", toGhat:"Barishal Ghat", departure:"20:00", arrival:"06:30", duration:"10h 30m", days:"Daily", color:"#2e7d32", logoLetter:"S",
    classes:[
      { id:"deck",   label:"Deck",         labelBn:"ডেক",            description:"Open-air deck seating. Fans along the railings and vendors on board.",                              pricePerUnit:100,  unitLabel:"per person", capacity:250, available:160, amenities:["Open air","Vendors"],                       color:"#0284c7" },
      { id:"single", label:"Single Cabin", labelBn:"এক বার্থ কেবিন", description:"Private single berth cabin with overhead fan, reading light and window.",                         pricePerUnit:580,  unitLabel:"per cabin",  capacity:32,  available:18,  amenities:["Fan","Bedding","Window"],                  color:"#7c3aed" },
      { id:"double", label:"Double Cabin", labelBn:"দুই বার্থ কেবিন", description:"Two berths in a private cabin with fan, fresh linens and storage under each bunk.",              pricePerUnit:1000, unitLabel:"per cabin",  capacity:20,  available:0,   amenities:["Fan","2 Berths","Bedding","Storage"],      color:"#0e7490" },
      { id:"vip",    label:"VIP Cabin",    labelBn:"ভিআইপি কেবিন",   description:"Deluxe upper-deck suite with AC, private bath and panoramic windows.",                          pricePerUnit:2600, unitLabel:"per cabin",  capacity:4,   available:1,   amenities:["AC","En-suite","Panoramic view"],          color:"#b45309" },
    ]},
  { id:"l3", name:"Rocket (BIWTC PS Ostrich)", operator:"BIWTC", fromGhat:"Sadarghat (Dhaka)", toGhat:"Hularhat Ghat", departure:"17:30", arrival:"10:00", duration:"16h 30m", days:"Wed, Sat", color:"#B71C1C", logoLetter:"R",
    classes:[
      { id:"deck",   label:"Deck",         labelBn:"ডেক",            description:"Historic paddle-steamer open deck. A bucket-list river journey on a 100-year-old vessel.",        pricePerUnit:150,  unitLabel:"per person", capacity:120, available:55,  amenities:["Open air","Heritage vessel"],              color:"#0284c7" },
      { id:"single", label:"Single Cabin", labelBn:"এক বার্থ কেবিন", description:"Wood-panelled colonial-era cabin with period furnishings, porthole and ceiling fan.",             pricePerUnit:800,  unitLabel:"per cabin",  capacity:18,  available:6,   amenities:["Fan","Heritage decor","Porthole"],         color:"#7c3aed" },
      { id:"double", label:"Double Cabin", labelBn:"দুই বার্থ কেবিন", description:"Original double-berth cabin with antique fittings and a large river-view porthole.",            pricePerUnit:1400, unitLabel:"per cabin",  capacity:10,  available:3,   amenities:["Fan","Antique decor","Porthole"],          color:"#0e7490" },
      { id:"vip",    label:"VIP Cabin",    labelBn:"ভিআইপি কেবিন",   description:"Captain's-level first-class suite — brass fixtures, private bathroom and butler service.",     pricePerUnit:3500, unitLabel:"per cabin",  capacity:2,   available:1,   amenities:["Fan","Butler","En-suite","First class"],   color:"#b45309" },
    ]},
  { id:"l4", name:"MV Parabat-11", operator:"Parabat Launch", fromGhat:"Sadarghat (Dhaka)", toGhat:"Bhola Ghat", departure:"19:00", arrival:"05:30", duration:"10h 30m", days:"Daily", color:"#6A1B9A", logoLetter:"P",
    classes:[
      { id:"deck",   label:"Deck",         labelBn:"ডেক",            description:"Wide open deck with ample space, river breeze and refreshment vendors.",                           pricePerUnit:90,   unitLabel:"per person", capacity:300, available:210, amenities:["Open air","Vendors","Space"],              color:"#0284c7" },
      { id:"single", label:"Single Cabin", labelBn:"এক বার্থ কেবিন", description:"Neat single berth cabin with fan, pillow and blanket.",                                           pricePerUnit:500,  unitLabel:"per cabin",  capacity:40,  available:22,  amenities:["Fan","Bedding"],                           color:"#7c3aed" },
      { id:"double", label:"Double Cabin", labelBn:"দুই বার্থ কেবিন", description:"Double berth cabin, ideal for families. Quiet interior deck position.",                          pricePerUnit:900,  unitLabel:"per cabin",  capacity:24,  available:11,  amenities:["Fan","2 Berths","Bedding"],                color:"#0e7490" },
      { id:"vip",    label:"VIP Cabin",    labelBn:"ভিআইপি কেবিন",   description:"Upper-deck VIP room with AC, sofa, writing desk and private bathroom.",                         pricePerUnit:2200, unitLabel:"per cabin",  capacity:6,   available:4,   amenities:["AC","Sofa","Desk","En-suite"],             color:"#b45309" },
    ]},
  { id:"l5", name:"MV Korotoa-3", operator:"Korotoa Nodi Launch", fromGhat:"Sadarghat (Dhaka)", toGhat:"Patuakhali Ghat", departure:"20:30", arrival:"06:30", duration:"10h 00m", days:"Daily", color:"#00695C", logoLetter:"K",
    classes:[
      { id:"deck",   label:"Deck",         labelBn:"ডেক",            description:"Main deck open seating with a night sky view over the river delta.",                              pricePerUnit:110,  unitLabel:"per person", capacity:280, available:95,  amenities:["Open air","Night river view"],             color:"#0284c7" },
      { id:"single", label:"Single Cabin", labelBn:"এক বার্থ কেবিন", description:"Compact private berth with fan and luggage rack below the bunk.",                               pricePerUnit:520,  unitLabel:"per cabin",  capacity:36,  available:0,   amenities:["Fan","Luggage rack"],                      color:"#7c3aed" },
      { id:"double", label:"Double Cabin", labelBn:"দুই বার্থ কেবিন", description:"Comfortable double berth cabin with reading lamps and coat hooks.",                             pricePerUnit:950,  unitLabel:"per cabin",  capacity:18,  available:8,   amenities:["Fan","2 Berths","Reading lamps"],          color:"#0e7490" },
      { id:"vip",    label:"VIP Cabin",    labelBn:"ভিআইপি কেবিন",   description:"Spacious AC VIP suite with private balcony access and river panorama.",                         pricePerUnit:2400, unitLabel:"per cabin",  capacity:4,   available:2,   amenities:["AC","Balcony","Panoramic view"],           color:"#b45309" },
    ]},
];

export const RESERVED_SEATS = new Set(["2A","2B","3C","4D","5A","5B","6C","7A"]);
export const RESERVED_PLANE_SEATS = new Set([
  "1A","1C","1D","2B","3A","3F","4C","5B","5E",
  "6A","6C","7D","8A","8F","9B","10C","10E","11A","12F","13B","14D","15A","16C","17F","18B","19E","20A",
]);

export const MOCK_TRIPS: TripRecord[] = [
  { id:"t1", mode:"air",    status:"upcoming",   ref:"NV-2026-81234", operator:"Biman Bangladesh Airlines", from:"Dhaka (DAC)",       to:"Chittagong (CGP)",   date:"22 Jul 2026", time:"07:00", arrival:"08:05", class:"Economy",       seats:"7A",                    paid:3450,  refundable:true,  refundAmount:3200, policyHours:4  },
  { id:"t2", mode:"train",  status:"upcoming",   ref:"NV-2026-82001", operator:"Subarna Express",           from:"Kamalapur (Dhaka)", to:"Chattogram",          date:"25 Jul 2026", time:"07:00", arrival:"13:20", class:"Snigdha (AC)",   seats:"B2 · 3U (Upper)",       paid:360,   refundable:true,  refundAmount:252,  policyHours:4  },
  { id:"t3", mode:"launch", status:"upcoming",   ref:"NV-2026-83500", operator:"MV Kirtankhola-1",         from:"Sadarghat (Dhaka)", to:"Barishal Ghat",       date:"28 Jul 2026", time:"18:00", arrival:"05:00", class:"VIP Cabin",      seats:"VIP Cabin × 1",         paid:2840,  refundable:true,  refundAmount:2240, policyHours:6  },
  { id:"t4", mode:"bus",    status:"upcoming",   ref:"NV-2026-84211", operator:"Green Line",               from:"Dhaka",             to:"Chittagong",           date:"30 Jul 2026", time:"07:00", arrival:"14:15", class:"AC",             seats:"3A, 3B",                paid:1000,  refundable:true,  refundAmount:750,  policyHours:6  },
  { id:"t5", mode:"bus",    status:"completed",  ref:"NV-2026-71001", operator:"Shyamoli NR",              from:"Dhaka",             to:"Rajshahi",             date:"10 Jul 2026", time:"09:00", arrival:"16:00", class:"AC Sleeper",     seats:"2C",                    paid:690,   refundable:false, refundAmount:0,    policyHours:6  },
  { id:"t6", mode:"train",  status:"completed",  ref:"NV-2026-72388", operator:"Ekota Express",            from:"Kamalapur (Dhaka)", to:"Rajshahi",             date:"5 Jul 2026",  time:"07:40", arrival:"13:10", class:"Shovon",         seats:"S3 · 4D",               paid:185,   refundable:false, refundAmount:0,    policyHours:4  },
  { id:"t7", mode:"air",    status:"completed",  ref:"NV-2026-73920", operator:"US-Bangla Airlines",      from:"Dhaka (DAC)",       to:"Cox's Bazar (CXB)",   date:"1 Jul 2026",  time:"10:00", arrival:"11:05", class:"Economy",        seats:"12F",                   paid:4470,  refundable:false, refundAmount:0,    policyHours:4  },
  { id:"t8", mode:"launch", status:"completed",  ref:"NV-2026-74100", operator:"Rocket (PS Ostrich)",     from:"Sadarghat (Dhaka)", to:"Hularhat Ghat",       date:"18 Jun 2026", time:"17:30", arrival:"10:00", class:"Single Cabin",   seats:"Single Cabin × 1",      paid:840,   refundable:false, refundAmount:0,    policyHours:6  },
  { id:"t9", mode:"bus",    status:"cancelled",  ref:"NV-2026-65500", operator:"Hanif Enterprise",        from:"Dhaka",             to:"Sylhet",               date:"3 Jun 2026",  time:"08:30", arrival:"16:00", class:"AC",             seats:"5B",                    paid:420,   refundable:true,  refundAmount:315,  policyHours:6  },
];

export const MODE_META: Record<TripMode,{ icon:React.ReactNode; label:string; color:string; bg:string; border:string }> = {
  bus:    { icon:React.createElement(BusIcon, {className:"w-4 h-4"}),    label:"Bus",    color:"text-orange-600 dark:text-orange-400",  bg:"bg-orange-50 dark:bg-orange-500/10",   border:"border-orange-200 dark:border-orange-500/30" },
  train:  { icon:React.createElement(TrainIcon, {className:"w-4 h-4"}),  label:"Train",  color:"text-blue-600 dark:text-blue-400",    bg:"bg-blue-50 dark:bg-blue-500/10",     border:"border-blue-200 dark:border-blue-500/30"   },
  air:    { icon:React.createElement(Plane, {className:"w-4 h-4"}),       label:"Flight", color:"text-indigo-600 dark:text-indigo-400",  bg:"bg-indigo-50 dark:bg-indigo-500/10",   border:"border-indigo-200 dark:border-indigo-500/30" },
  launch: { icon:React.createElement(FerryIcon, {className:"w-4 h-4"}),  label:"Launch", color:"text-teal-600 dark:text-teal-400",    bg:"bg-teal-50 dark:bg-teal-500/10",     border:"border-teal-200 dark:border-teal-500/30"   },
};

export const STATUS_META: Record<TripStatus,{ label:string; color:string; bg:string; dot:string }> = {
  upcoming:  { label:"Upcoming",  color:"text-emerald-700 dark:text-emerald-300", bg:"bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30", dot:"bg-emerald-500" },
  completed: { label:"Completed", color:"text-slate-600 dark:text-slate-400",   bg:"bg-slate-100 dark:bg-slate-500/15 border border-slate-200 dark:border-slate-500/30",    dot:"bg-slate-400"   },
  cancelled: { label:"Cancelled", color:"text-rose-600 dark:text-rose-400",    bg:"bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30",       dot:"bg-rose-400"    },
};

export const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
export const DAYS   = ["Su","Mo","Tu","We","Th","Fr","Sa"];

export const STATIONS = ["Kamalapur (Dhaka)","Chattogram","Sylhet","Rajshahi","Khulna"];
export const BD_AIRPORTS = [
  { code:"DAC", city:"Dhaka",        name:"Hazrat Shahjalal International" },
  { code:"CGP", city:"Chittagong",   name:"Shah Amanat International" },
  { code:"ZYL", city:"Sylhet",       name:"Osmani International" },
  { code:"CXB", city:"Cox's Bazar",  name:"Cox's Bazar Airport" },
  { code:"JSR", city:"Jessore",      name:"Jessore Airport" },
];
export const GHATS = ["Sadarghat (Dhaka)","Barishal Ghat","Bhola Ghat","Patuakhali Ghat","Hularhat Ghat"];

export const POPULAR_ROUTES: Record<string, {name:string;from:string;to:string;fare:string;time:string;rating:number}[]> = { launch:[
  { name:"MV Kirtankhola-1",        from:"Sadarghat", to:"Barishal",    fare:"৳120", time:"18:00", rating:4.7 },
  { name:"MV Sundarban-9",           from:"Sadarghat", to:"Barishal",    fare:"৳100", time:"20:00", rating:4.8 },
  { name:"Rocket (PS Ostrich)",      from:"Sadarghat", to:"Hularhat",    fare:"৳150", time:"17:30", rating:4.9 },
  { name:"MV Parabat-11",            from:"Sadarghat", to:"Bhola",       fare:"৳90",  time:"19:00", rating:4.5 },
  { name:"MV Korotoa-3",             from:"Sadarghat", to:"Patuakhali",  fare:"৳110", time:"20:30", rating:4.6 },
  { name:"MV Sundarban-11",          from:"Sadarghat", to:"Barishal",    fare:"৳100", time:"21:00", rating:4.7 },
],
  bus: [
    { name:"Green Line",        from:"Dhaka", to:"Chittagong", fare:"৳480", time:"07:00", rating:4.8 },
    { name:"Hanif Enterprise",  from:"Dhaka", to:"Sylhet",     fare:"৳380", time:"08:30", rating:4.6 },
    { name:"Shyamoli NR",       from:"Dhaka", to:"Rajshahi",   fare:"৳350", time:"09:00", rating:4.9 },
    { name:"SR Travels",        from:"Dhaka", to:"Khulna",     fare:"৳520", time:"22:30", rating:4.3 },
    { name:"National Travels",  from:"Dhaka", to:"Cox's Bazar",fare:"৳650", time:"21:00", rating:4.5 },
    { name:"BRTC",              from:"Dhaka", to:"Barisal",    fare:"৳280", time:"10:30", rating:4.1 },
  ],
  train: [
    { name:"Subarna Express", from:"Dhaka", to:"Chittagong", fare:"৳165", time:"07:00", rating:4.8 },
    { name:"Turna Nirjhar",   from:"Dhaka", to:"Sylhet",     fare:"৳145", time:"06:00", rating:4.9 },
    { name:"Ekota Express",   from:"Dhaka", to:"Rajshahi",   fare:"৳140", time:"07:40", rating:4.7 },
    { name:"Sundarban Exp.",  from:"Dhaka", to:"Khulna",     fare:"৳215", time:"06:20", rating:4.6 },
    { name:"Parabat Express", from:"Dhaka", to:"Sylhet",     fare:"৳145", time:"10:00", rating:4.5 },
    { name:"Mahanagar Prov.", from:"Dhaka", to:"Chittagong", fare:"৳165", time:"15:30", rating:4.7 },
  ],
  air: [
    { name:"Biman Bangladesh", from:"DAC", to:"CGP", fare:"৳3,200", time:"07:00", rating:4.5 },
    { name:"US-Bangla",        from:"DAC", to:"ZYL", fare:"৳3,800", time:"09:30", rating:4.4 },
    { name:"NovoAir",          from:"DAC", to:"CGP", fare:"৳2,600", time:"13:00", rating:4.3 },
    { name:"Air Astra",        from:"DAC", to:"ZYL", fare:"৳3,500", time:"11:30", rating:4.6 },
    { name:"US-Bangla",        from:"DAC", to:"CXB", fare:"৳4,200", time:"10:00", rating:4.4 },
    { name:"Biman Bangladesh", from:"DAC", to:"ZYL", fare:"৳3,800", time:"08:00", rating:4.5 },
  ],
};
