// ─── Global theme + i18n ──────────────────────────────────────────────────────
export type Lang = "en" | "bn";
/* `satisfies` rather than a Record<string,string> annotation: each language
   keeps its own exact key set, so reading `t.someKey` fails to compile unless
   BOTH languages define it. A string added to English but forgotten in Bangla
   is caught here instead of rendering as a blank on the Bangla screen. */
export const STR = {
  en: {
    heroTagBus:"Bus", heroTagTrain:"Train", heroTagAir:"Flights", heroTagLaunch:"Launch & Ferry",
    heroBus:"Book Bus Tickets\nAcross Bangladesh", heroTrain:"Book Train Tickets\nAcross Bangladesh",
    heroAir:"Book Flights\nAcross Bangladesh", heroLaunch:"Book Launch & Ferry\nTickets Online",
    subBus:"500+ routes · AC & Non-AC · Fastest booking",
    subTrain:"Intercity trains · Real-time berth availability · E-tickets",
    subAir:"Biman · US-Bangla · NovoAir · Air Astra — real-time seat availability",
    subLaunch:"BIWTC Rocket · Sundarban · Parabat · overnight river journeys",
    searchBus:"Search Bus Tickets", searchTrain:"Search Train Tickets",
    searchFlight:"Search Flights", searchLaunch:"Search Launches",
    popularBus:"Popular Bus Routes", popularTrain:"Popular Train Routes",
    popularAir:"Popular Flight Routes", popularLaunch:"Popular River Routes",
    fromStation:"From Station", toStation:"To Station",
    fromAirport:"From Airport", toAirport:"To Airport",
    fromGhat:"From Ghat", toGhat:"To Ghat",
    travelDate:"Travel Date", passengers:"Passengers", cabinClass:"Cabin Class",
    dashGreeting:"Good journey!", dashSub:"Manage your bookings, profile & preferences.",
    upcomingTrips:"Upcoming Trips", pastTrips:"Past Trips", profile:"Profile",
    newBooking:"New Booking", signOut:"Sign out",
    appearance:"Appearance", language:"Language",
    light:"Light", dark:"Dark",
    notifications:"Notifications",

    /* ── Today's Offer ── */
    todaysOffer:"Today's Offer", todaysOfferEyebrow:"Today's Offer",
    todaysOfferCode:"Use code", todaysOfferCopy:"Copy", todaysOfferCopied:"Copied",
    todaysOfferClose:"Close",
    todaysOfferCount:"Offer {n} of {total}",

    /* ── Dashboard ── */
    home:"Home", verified:"Verified",
    statTotalTrips:"Total Trips", statTotalTripsSub:"all time",
    statUpcoming:"Upcoming", statUpcomingSub:"booked",
    statModes:"Modes Used", statModesSub:"bus/train/air/launch",
    statSpent:"Total Spent", statSpentSub:"lifetime",
    loadingTrips:"Loading your trips…", loadTripsFailed:"Couldn't load your trips.",
    apiHint:"Please check your connection and try again.", tryAgain:"Try again",
    noUpcoming:"No upcoming trips",
    noUpcomingSub:"You have no upcoming bookings. Start planning your next journey!",
    bookATrip:"Book a Trip", cancelledHeading:"Cancelled",
    noHistory:"No travel history yet", noHistorySub:"Your completed journeys will appear here.",
    tripOne:"{n} trip", tripMany:"{n} trips",

    /* ── Trip card ── */
    colDate:"Date", colDeparts:"Departs", colClass:"Class", colSeats:"Seats", colSelection:"Selection",
    totalPaid:"Total Paid", ticket:"Ticket", cancel:"Cancel", rebook:"Rebook", refunded:"৳{amt} refunded",
    modeBus:"Bus", modeTrain:"Train", modeAir:"Flight", modeLaunch:"Launch",
    statusUpcoming:"Upcoming", statusCompleted:"Completed", statusCancelled:"Cancelled",

    /* ── Cancel dialog ── */
    cancelBooking:"Cancel Booking", bookingCancelled:"Booking Cancelled",
    cancelConfirmedFor:"Cancellation confirmed for {ref}.",
    refundInitiated:"Refund Initiated",
    refundEta:"Expected to your original payment method within 5–7 business days.",
    done:"Done", cancellationPolicy:"Cancellation Policy",
    policyBody:"Cancellations made more than {hours} before departure are eligible for a partial refund. No refund is issued for same-day cancellations or no-shows.",
    hoursUnit:"{n} hours",
    amountPaid:"Amount paid", cancellationFee:"Cancellation fee ({pct})",
    refundAmount:"Refund amount", noRefund:"No refund",
    nonRefundableBody:"This ticket is {nr}. You will not receive any refund upon cancellation.",
    nonRefundable:"non-refundable",
    keepBooking:"Keep Booking", cancelling:"Cancelling…", confirmCancel:"Confirm Cancel",
    cancelFailed:"Couldn't cancel this booking. Please try again.",

    /* ── Profile ── */
    personalInfo:"Personal Information", changePhoto:"Change photo", yourName:"Your Name",
    verifiedAccount:"Verified account", removePhoto:"Remove photo",
    fullName:"Full Name", fullNamePh:"Your full name", phoneNumber:"Phone Number",
    emailAddress:"Email Address", emailLockedHint:"Set when you signed up and can't be changed",
    saving:"Saving…", saved:"Saved!", saveChanges:"Save Changes", saveFailed:"Couldn't save your changes.",
    avatarType:"Use a JPG, PNG or WEBP image.", avatarSize:"Choose an image under 3MB.",
    avatarUploadFailed:"Couldn't upload that image.", avatarRemoveFailed:"Couldn't remove the photo.",
    changePassword:"Change Password", currentPassword:"Current Password",
    newPassword:"New Password", confirmNewPassword:"Confirm New Password",
    pwEnterCurrent:"Enter your current password", pwEnterNew:"Enter a new password",
    pwTooShort:"New password must be at least 6 characters",
    pwSame:"That's the same as your current password", pwMismatch:"Passwords don't match",
    pwUpdateFailed:"Couldn't update your password.",
    updating:"Updating…", passwordUpdated:"Password updated", updatePassword:"Update Password",
    preferences:"Preferences",
    smsAlerts:"SMS Alerts", smsAlertsSub:"Booking confirmations and OTPs via SMS",
    emailUpdates:"Email Updates", emailUpdatesSub:"E-tickets and booking changes to your email",
    offers:"Offers & Deals", offersSub:"Promotional fares and seasonal discounts",
    dangerZone:"Danger Zone",
    dangerBody:"Deleting your account is permanent and cannot be undone. All booking history will be lost.",
    deleteMyAccount:"Delete My Account", enterPwToConfirm:"Enter your password to confirm.",
    yourPassword:"Your password", deleting:"Deleting…", permanentlyDelete:"Permanently Delete",
    keepMyAccount:"Keep My Account", deleteFailed:"Couldn't delete the account.",
    strengthWeak:"Weak password", strengthFair:"Fair password", strengthStrong:"Strong password",

    /* ── Ticket download / email ── */
    emailTicket:"Email", emailing:"Sending…", emailSentTo:"Sent to {to}",
    emailWait:"Just sent — try again in a minute", emailOff:"Ticket email isn't set up yet",
    emailFailed:"Couldn't send — try again", downloading:"Downloading…",
    downloadFailed:"Couldn't download the ticket",

    /* ── Accounts that joined through Google (no password yet) ── */
    setPassword:"Set a Password", passwordSet:"Password set",
    setPasswordHint:"You sign in with Google or Facebook. Add a password to also sign in with your email.",
    typeEmailToConfirm:"Type your account email to confirm.",
  },
  bn: {
    heroTagBus:"বাস", heroTagTrain:"ট্রেন", heroTagAir:"ফ্লাইট", heroTagLaunch:"লঞ্চ ও ফেরি",
    heroBus:"বাংলাদেশে বাসের\nটিকেট বুক করুন", heroTrain:"বাংলাদেশে ট্রেনের\nটিকেট বুক করুন",
    heroAir:"বাংলাদেশে ফ্লাইট\nটিকেট বুক করুন", heroLaunch:"লঞ্চ ও ফেরির টিকেট\nঅনলাইনে বুক করুন",
    subBus:"৫০০+ রুট · এসি ও নন-এসি · দ্রুততম বুকিং",
    subTrain:"আন্তঃনগর ট্রেন · রিয়েল-টাইম আসন প্রাপ্যতা · ই-টিকেট",
    subAir:"বিমান · ইউএস-বাংলা · নভো এয়ার · এয়ার অ্যাস্ট্রা",
    subLaunch:"বিআইডব্লিউটিসি রকেট · সুন্দরবন · পারাবত · রাতের নৌযাত্রা",
    searchBus:"বাস খুঁজুন", searchTrain:"ট্রেন খুঁজুন",
    searchFlight:"ফ্লাইট খুঁজুন", searchLaunch:"লঞ্চ খুঁজুন",
    popularBus:"জনপ্রিয় বাস রুট", popularTrain:"জনপ্রিয় ট্রেন রুট",
    popularAir:"জনপ্রিয় ফ্লাইট রুট", popularLaunch:"জনপ্রিয় নদী পথ",
    fromStation:"থেকে স্টেশন", toStation:"যে স্টেশনে",
    fromAirport:"থেকে বিমানবন্দর", toAirport:"যে বিমানবন্দরে",
    fromGhat:"থেকে ঘাট", toGhat:"যে ঘাটে",
    travelDate:"যাত্রার তারিখ", passengers:"যাত্রী", cabinClass:"কেবিন শ্রেণী",
    dashGreeting:"শুভ যাত্রা!", dashSub:"আপনার বুকিং, প্রোফাইল ও পছন্দ পরিচালনা করুন।",
    upcomingTrips:"আসন্ন যাত্রা", pastTrips:"পূর্ববর্তী যাত্রা", profile:"প্রোফাইল",
    newBooking:"নতুন বুকিং", signOut:"সাইন আউট",
    appearance:"থিম", language:"ভাষা",
    light:"আলো", dark:"অন্ধকার",
    notifications:"বিজ্ঞপ্তি",

    /* ── Today's Offer ── */
    todaysOffer:"আজকের অফার", todaysOfferEyebrow:"আজকের অফার",
    todaysOfferCode:"কোড ব্যবহার করুন", todaysOfferCopy:"কপি", todaysOfferCopied:"কপি হয়েছে",
    todaysOfferClose:"বন্ধ করুন",
    todaysOfferCount:"অফার {n} / {total}",

    /* ── Dashboard ── */
    home:"হোম", verified:"যাচাইকৃত",
    statTotalTrips:"মোট যাত্রা", statTotalTripsSub:"সর্বমোট",
    statUpcoming:"আসন্ন", statUpcomingSub:"বুক করা",
    statModes:"ব্যবহৃত মাধ্যম", statModesSub:"বাস/ট্রেন/বিমান/লঞ্চ",
    statSpent:"মোট খরচ", statSpentSub:"এ পর্যন্ত",
    loadingTrips:"আপনার যাত্রাগুলো লোড হচ্ছে…", loadTripsFailed:"আপনার যাত্রাগুলো লোড করা যায়নি।",
    apiHint:"পোর্ট ৪০০০-এ API চালু আছে কিনা দেখুন।", tryAgain:"আবার চেষ্টা করুন",
    noUpcoming:"কোনো আসন্ন যাত্রা নেই",
    noUpcomingSub:"আপনার কোনো আসন্ন বুকিং নেই। পরের যাত্রার পরিকল্পনা শুরু করুন!",
    bookATrip:"যাত্রা বুক করুন", cancelledHeading:"বাতিলকৃত",
    noHistory:"এখনো কোনো ভ্রমণ ইতিহাস নেই", noHistorySub:"আপনার সম্পন্ন যাত্রাগুলো এখানে দেখা যাবে।",
    tripOne:"{n}টি যাত্রা", tripMany:"{n}টি যাত্রা",

    /* ── Trip card ── */
    colDate:"তারিখ", colDeparts:"ছাড়ার সময়", colClass:"শ্রেণী", colSeats:"আসন", colSelection:"নির্বাচন",
    totalPaid:"মোট পরিশোধ", ticket:"টিকেট", cancel:"বাতিল", rebook:"আবার বুক করুন", refunded:"৳{amt} ফেরত দেওয়া হয়েছে",
    modeBus:"বাস", modeTrain:"ট্রেন", modeAir:"ফ্লাইট", modeLaunch:"লঞ্চ",
    statusUpcoming:"আসন্ন", statusCompleted:"সম্পন্ন", statusCancelled:"বাতিল",

    /* ── Cancel dialog ── */
    cancelBooking:"বুকিং বাতিল করুন", bookingCancelled:"বুকিং বাতিল হয়েছে",
    cancelConfirmedFor:"{ref}-এর বাতিলকরণ নিশ্চিত হয়েছে।",
    refundInitiated:"ফেরত প্রক্রিয়া শুরু হয়েছে",
    refundEta:"৫–৭ কার্যদিবসের মধ্যে আপনার মূল পেমেন্ট মাধ্যমে পৌঁছানোর কথা।",
    done:"ঠিক আছে", cancellationPolicy:"বাতিলকরণ নীতি",
    policyBody:"যাত্রার {hours}-এর বেশি আগে বাতিল করলে আংশিক ফেরত পাওয়া যাবে। একই দিনে বাতিল বা অনুপস্থিত থাকলে কোনো ফেরত দেওয়া হয় না।",
    hoursUnit:"{n} ঘণ্টা",
    amountPaid:"পরিশোধিত অর্থ", cancellationFee:"বাতিলকরণ ফি ({pct})",
    refundAmount:"ফেরতের পরিমাণ", noRefund:"কোনো ফেরত নেই",
    nonRefundableBody:"এই টিকেটটি {nr}। বাতিল করলে কোনো অর্থ ফেরত পাবেন না।",
    nonRefundable:"অফেরতযোগ্য",
    keepBooking:"বুকিং রাখুন", cancelling:"বাতিল হচ্ছে…", confirmCancel:"বাতিল নিশ্চিত করুন",
    cancelFailed:"বুকিংটি বাতিল করা যায়নি। আবার চেষ্টা করুন।",

    /* ── Profile ── */
    personalInfo:"ব্যক্তিগত তথ্য", changePhoto:"ছবি পরিবর্তন করুন", yourName:"আপনার নাম",
    verifiedAccount:"যাচাইকৃত অ্যাকাউন্ট", removePhoto:"ছবি সরান",
    fullName:"পূর্ণ নাম", fullNamePh:"আপনার পূর্ণ নাম", phoneNumber:"ফোন নম্বর",
    emailAddress:"ইমেইল ঠিকানা", emailLockedHint:"সাইন আপের সময় নির্ধারিত, পরিবর্তন করা যায় না",
    saving:"সংরক্ষণ হচ্ছে…", saved:"সংরক্ষিত!", saveChanges:"পরিবর্তন সংরক্ষণ করুন", saveFailed:"পরিবর্তনগুলো সংরক্ষণ করা যায়নি।",
    avatarType:"JPG, PNG বা WEBP ছবি ব্যবহার করুন।", avatarSize:"৩MB-এর কম আকারের ছবি বেছে নিন।",
    avatarUploadFailed:"ছবিটি আপলোড করা যায়নি।", avatarRemoveFailed:"ছবিটি সরানো যায়নি।",
    changePassword:"পাসওয়ার্ড পরিবর্তন", currentPassword:"বর্তমান পাসওয়ার্ড",
    newPassword:"নতুন পাসওয়ার্ড", confirmNewPassword:"নতুন পাসওয়ার্ড নিশ্চিত করুন",
    pwEnterCurrent:"বর্তমান পাসওয়ার্ড লিখুন", pwEnterNew:"নতুন পাসওয়ার্ড লিখুন",
    pwTooShort:"নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে",
    pwSame:"এটি আপনার বর্তমান পাসওয়ার্ডের মতোই", pwMismatch:"পাসওয়ার্ড মিলছে না",
    pwUpdateFailed:"পাসওয়ার্ড আপডেট করা যায়নি।",
    updating:"আপডেট হচ্ছে…", passwordUpdated:"পাসওয়ার্ড আপডেট হয়েছে", updatePassword:"পাসওয়ার্ড আপডেট করুন",
    preferences:"পছন্দসমূহ",
    smsAlerts:"এসএমএস সতর্কতা", smsAlertsSub:"এসএমএসে বুকিং নিশ্চিতকরণ ও ওটিপি",
    emailUpdates:"ইমেইল আপডেট", emailUpdatesSub:"আপনার ইমেইলে ই-টিকেট ও বুকিং পরিবর্তন",
    offers:"অফার ও ছাড়", offersSub:"প্রচারমূলক ভাড়া ও মৌসুমি ছাড়",
    dangerZone:"ঝুঁকিপূর্ণ অংশ",
    dangerBody:"অ্যাকাউন্ট মুছে ফেলা স্থায়ী এবং আর ফেরানো যাবে না। সব বুকিং ইতিহাস হারিয়ে যাবে।",
    deleteMyAccount:"আমার অ্যাকাউন্ট মুছুন", enterPwToConfirm:"নিশ্চিত করতে আপনার পাসওয়ার্ড লিখুন।",
    yourPassword:"আপনার পাসওয়ার্ড", deleting:"মুছে ফেলা হচ্ছে…", permanentlyDelete:"স্থায়ীভাবে মুছুন",
    keepMyAccount:"অ্যাকাউন্ট রাখুন", deleteFailed:"অ্যাকাউন্টটি মুছে ফেলা যায়নি।",
    strengthWeak:"দুর্বল পাসওয়ার্ড", strengthFair:"মাঝারি পাসওয়ার্ড", strengthStrong:"শক্তিশালী পাসওয়ার্ড",

    /* ── Ticket download / email ── */
    emailTicket:"ইমেইল", emailing:"পাঠানো হচ্ছে…", emailSentTo:"{to}-এ পাঠানো হয়েছে",
    emailWait:"এইমাত্র পাঠানো হয়েছে — এক মিনিট পরে আবার চেষ্টা করুন", emailOff:"টিকেট ইমেইল এখনো চালু করা হয়নি",
    emailFailed:"পাঠানো যায়নি — আবার চেষ্টা করুন", downloading:"ডাউনলোড হচ্ছে…",
    downloadFailed:"টিকেট ডাউনলোড করা যায়নি",

    /* ── Accounts that joined through Google (no password yet) ── */
    setPassword:"পাসওয়ার্ড সেট করুন", passwordSet:"পাসওয়ার্ড সেট হয়েছে",
    setPasswordHint:"আপনি Google বা Facebook দিয়ে সাইন ইন করেন। ইমেইল দিয়েও সাইন ইন করতে একটি পাসওয়ার্ড যোগ করুন।",
    typeEmailToConfirm:"নিশ্চিত করতে আপনার অ্যাকাউন্টের ইমেইল লিখুন।",
  },
} satisfies Record<Lang, Record<string, string>>;

export type StrKey = keyof typeof STR.en;

// ─── Types ────────────────────────────────────────────────────────────────────
export type Page =
  | "home" | "auth" | "admin-login" | "dashboard"
  | "bus-results"    | "bus-seats"
  | "train-results"  | "train-seats"
  | "air-results"    | "air-seats"
  | "launch-results" | "launch-cabin"
  | "passenger" | "air-passenger"
  | "payment" | "confirmation" | "boarding-pass";

export type SeatStatus = "available" | "reserved" | "selected";
export type PayMethod = "card" | "bkash" | "nagad" | "rocket";

export interface BusResult {
  id: string; operator: string; type: string; departure: string; arrival: string;
  duration: string; price: number; seatsLeft: number; rating: number;
  amenities: string[]; color: string; express: boolean;
}
export interface Seat { id: string; label: string; row: number; col: string; status: SeatStatus }

export interface TrainClass {
  /** The fare_class id — what the seat-map and booking endpoints key off. */
  id: string; code: string; label: string; shortLabel: string; price: number; available: number;
}
export interface TrainResult {
  /** The dated trip id — what the seat-map and booking endpoints key off. */
  id: string; name: string; number: string;
  fromStation: string; toStation: string; fromCode: string; toCode: string;
  departure: string; arrival: string; duration: string; days: string;
  classes: TrainClass[];
}
export interface Berth {
  id: string; coach: string; label: string; typeLabel: string;
  type: "lower"|"upper"|"side-lower"|"side-upper"; comp: number; status: SeatStatus;
}
export interface TrainSeat { id: string; coach: string; label: string; row: number; col: string; status: SeatStatus }

export interface FlightCabin {
  /** The fare_class id — what the seat-map and booking endpoints key off. */
  id: string; code: "economy" | "business";
  label: string; price: number; seatsLeft: number; baggage: string; refundable: boolean;
}
export interface FlightResult {
  /** The dated trip id — what the seat-map and booking endpoints key off. */
  id: string; date: string;
  airline: string; airlineCode: string; flightNumber: string;
  fromCity: string; fromCode: string; fromAirport: string;
  toCity: string;   toCode: string; toAirport: string;
  departure: string; arrival: string; duration: string;
  aircraft: string; stops: number;
  color: string; logoLetter: string;
  cabins: FlightCabin[];
}
export interface AirSeat { id: string; label: string; row: number; col: string; type: "window"|"middle"|"aisle"; cabin: "economy"|"business"; status: SeatStatus }

export type PlaneSeatCol = "A"|"B"|"C"|"D"|"E"|"F";

export interface LaunchCabinClass {
  /** The fare_class id — what the booking endpoint keys off. */
  id: string; code: "deck" | "single" | "double" | "vip";
  label: string; labelBn: string;
  description: string;
  pricePerUnit: number;
  unitLabel: string;
  capacity: number;
  available: number;
  amenities: string[];
  color: string;
}
export interface LaunchResult {
  /** The dated trip id — what the booking endpoint keys off. */
  id: string; date: string;
  name: string; operator: string;
  fromGhat: string; toGhat: string;
  departure: string; arrival: string; duration: string;
  days: string; color: string; logoLetter: string;
  classes: LaunchCabinClass[];
}
/** One numbered unit within a class — a Deck seat or a whole Single/Double/
 *  VIP cabin, e.g. "D14" or "S3". */
export interface LaunchUnit { id: string; label: string; status: SeatStatus }

/** A dated bus departure, as returned by GET /api/bus/trips/:id. */
export interface BusTrip {
  id: string; date: string;
  operator: string; color: string; rating: number;
  fareClassId: string; type: string; price: number;
  from: string; to: string;
  departure: string; arrival: string; duration: string;
  amenities: string[]; express: boolean;
  boardingPoints: string[]; droppingPoints: string[];
  seatsLeft: number;
}

export interface SeatLayout { rows: number; cols: string[]; aisleAfter: number }

/** What the server confirms once a booking is paid for. */
export interface BookingReceipt {
  ref: string; tripId: string; seats: string[];
  /** Bus only — train has no boarding/dropping point concept. */
  boardingPoint?: string; droppingPoint?: string;
  seatTotal: number;
  fees: { service: number; convenience: number };
  /** Set only when a promo code was applied and accepted server-side. */
  offerCode?: string | null;
  discount?: number;
  total: number;
  payment: { txn_ref: string; method: string; amount: number; paid_at: string };
  /** What happened to the ticket email, decided the moment the booking
   *  committed. `sending` is as far as the booking response can know — the
   *  send itself finishes in the background. */
  ticketEmail?: { status: "sending" | "opted_out" | "disabled" | "failed"; to?: string };
}

export interface BookingState {
  mode: "bus" | "train" | "air" | "launch";
  bus?: BusResult;
  busTrip?: BusTrip;
  receipt?: BookingReceipt;
  train?: TrainResult; trainClass?: TrainClass; trainCoach: string;
  /** How many passengers the traveller searched for — caps how many seats
   *  or berths they're allowed to select on the seat-selection page. */
  trainPax: number;
  flight?: FlightResult; flightCabin?: FlightCabin;
  /** How many passengers the traveller searched for — caps how many seats
   *  they're allowed to select on the seat-selection page. */
  airPax: number;
  launch?: LaunchResult; launchCabin?: LaunchCabinClass; launchQty: number;
  seats: string[];
  boarding: string; dropping: string;
  passenger: { name: string; phone: string; email: string; gender: string; dob: string; passport: string };
  payMethod: PayMethod;
  ticketId: string;
  /** A promo code the traveller applied on the payment page, and the
   *  discount the server confirmed for it — only bus/train actually charge
   *  a discounted total; air/launch still show it but don't persist it. */
  promoCode?: string;
  discount?: number;
}

export type HPage = "bus" | "train" | "air" | "launch";

export type TripMode = "bus" | "train" | "air" | "launch";
export type TripStatus = "upcoming" | "completed" | "cancelled";

export interface TripRecord {
  id: string; mode: TripMode; status: TripStatus;
  ref: string;
  operator: string; from: string; to: string;
  date: string; time: string; arrival: string;
  class: string; seats: string;
  paid: number; refundable: boolean; refundAmount: number;
  policyHours: number;
}

export const INIT_BOOKING: BookingState = {
  mode:"bus", trainCoach:"B1", trainPax:1, airPax:1, launchQty:1,
  seats:[], boarding:"Sayedabad (Dhaka)", dropping:"Dampara (Chittagong)",
  passenger:{ name:"",phone:"",email:"",gender:"male",dob:"",passport:"" },
  payMethod:"bkash", ticketId:"",
};
