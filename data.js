/* =========================================================
   DormMate – sample data
   Everything the pages show comes from here for now.
   In Sprint 2 these arrays get replaced by calls to the backend API
   (for example: fetch('/api/listings')). Keep the same field names
   so the pages don't need to change.
   ========================================================= */

window.DM_DATA = {

  // Universities students can search around, grouped by city.
  // lat / lng are approximate campus locations (check and correct before the final demo).
  // To add one: copy a line, give it a new short id, its name, city and map position.
  universities: [
    { id: "nsu",   city: "Dhaka", name: "North South University", lat: 23.8151, lng: 90.4255 },
    { id: "iub",   city: "Dhaka", name: "Independent University, Bangladesh", lat: 23.8158, lng: 90.4277 },
    { id: "aiub",  city: "Dhaka", name: "American International University-Bangladesh", lat: 23.8223, lng: 90.4273 },
    { id: "bracu", city: "Dhaka", name: "BRAC University", lat: 23.7727, lng: 90.4255 },
    { id: "ewu",   city: "Dhaka", name: "East West University", lat: 23.7685, lng: 90.4255 },
    { id: "uiu",   city: "Dhaka", name: "United International University", lat: 23.7976, lng: 90.4497 },
    { id: "aust",  city: "Dhaka", name: "Ahsanullah University of Science and Technology", lat: 23.7639, lng: 90.4069 },
    { id: "du",    city: "Dhaka", name: "University of Dhaka", lat: 23.7340, lng: 90.3929 },
    { id: "buet",  city: "Dhaka", name: "Bangladesh University of Engineering and Technology", lat: 23.7268, lng: 90.3923 },
    { id: "jnu",   city: "Dhaka", name: "Jagannath University", lat: 23.7086, lng: 90.4113 },
    { id: "uap",   city: "Dhaka", name: "University of Asia Pacific", lat: 23.7545, lng: 90.3896 },
    { id: "ulab",  city: "Dhaka", name: "University of Liberal Arts Bangladesh", lat: 23.7548, lng: 90.3600 },
    { id: "stamford", city: "Dhaka", name: "Stamford University Bangladesh", lat: 23.7447, lng: 90.4101 },
    { id: "bubt",  city: "Dhaka", name: "Bangladesh University of Business and Technology", lat: 23.8116, lng: 90.3571 },
    { id: "bup",   city: "Dhaka", name: "Bangladesh University of Professionals", lat: 23.8382, lng: 90.3593 },
    { id: "mist",  city: "Dhaka", name: "Military Institute of Science and Technology", lat: 23.8375, lng: 90.3580 },
    { id: "sau",   city: "Dhaka", name: "Sher-e-Bangla Agricultural University", lat: 23.7718, lng: 90.3753 },
    { id: "butex", city: "Dhaka", name: "Bangladesh University of Textiles", lat: 23.7612, lng: 90.3995 },
    { id: "diu",   city: "Dhaka", name: "Daffodil International University", lat: 23.8765, lng: 90.3210 },
    { id: "ju",    city: "Dhaka", name: "Jahangirnagar University", lat: 23.8810, lng: 90.2675 },
    { id: "iut",   city: "Gazipur", name: "Islamic University of Technology", lat: 23.9480, lng: 90.3793 },
    { id: "cu",    city: "Chattogram", name: "University of Chittagong", lat: 22.4716, lng: 91.7877 },
    { id: "cuet",  city: "Chattogram", name: "Chittagong University of Engineering and Technology", lat: 22.4620, lng: 91.9710 },
    { id: "sust",  city: "Sylhet", name: "Shahjalal University of Science and Technology", lat: 24.9180, lng: 91.8320 },
    { id: "ru",    city: "Rajshahi", name: "University of Rajshahi", lat: 24.3700, lng: 88.6360 },
    { id: "ruet",  city: "Rajshahi", name: "Rajshahi University of Engineering and Technology", lat: 24.3637, lng: 88.6282 },
    { id: "ku",    city: "Khulna", name: "Khulna University", lat: 22.8030, lng: 89.5340 },
    { id: "kuet",  city: "Khulna", name: "Khulna University of Engineering and Technology", lat: 22.9000, lng: 89.5020 },
    { id: "bau",   city: "Mymensingh", name: "Bangladesh Agricultural University", lat: 24.7260, lng: 90.4290 },
    { id: "brur",  city: "Rangpur", name: "Begum Rokeya University", lat: 25.7166, lng: 89.2576 }
  ],

  // Areas students can search in, and owners pick for their listing (centre of each area, approximate)
  areas: [
    { name: "Bashundhara R/A", city: "Dhaka", lat: 23.8190, lng: 90.4320 },
    { name: "Kuril", city: "Dhaka", lat: 23.8180, lng: 90.4210 },
    { name: "Baridhara", city: "Dhaka", lat: 23.8000, lng: 90.4210 },
    { name: "Badda", city: "Dhaka", lat: 23.7805, lng: 90.4265 },
    { name: "Aftabnagar", city: "Dhaka", lat: 23.7670, lng: 90.4380 },
    { name: "Rampura", city: "Dhaka", lat: 23.7615, lng: 90.4210 },
    { name: "Gulshan", city: "Dhaka", lat: 23.7925, lng: 90.4078 },
    { name: "Banani", city: "Dhaka", lat: 23.7937, lng: 90.4043 },
    { name: "Mohakhali", city: "Dhaka", lat: 23.7781, lng: 90.3990 },
    { name: "Tejgaon", city: "Dhaka", lat: 23.7630, lng: 90.3990 },
    { name: "Farmgate", city: "Dhaka", lat: 23.7572, lng: 90.3897 },
    { name: "Dhanmondi", city: "Dhaka", lat: 23.7465, lng: 90.3760 },
    { name: "Mohammadpur", city: "Dhaka", lat: 23.7660, lng: 90.3580 },
    { name: "Mirpur", city: "Dhaka", lat: 23.8223, lng: 90.3654 },
    { name: "Uttara", city: "Dhaka", lat: 23.8759, lng: 90.3795 },
    { name: "Khilgaon", city: "Dhaka", lat: 23.7515, lng: 90.4260 },
    { name: "Motijheel", city: "Dhaka", lat: 23.7330, lng: 90.4180 },
    { name: "Azimpur", city: "Dhaka", lat: 23.7270, lng: 90.3860 },
    { name: "Old Dhaka", city: "Dhaka", lat: 23.7150, lng: 90.4060 },
    { name: "Savar", city: "Dhaka", lat: 23.8583, lng: 90.2667 },
    { name: "Ashulia", city: "Dhaka", lat: 23.8900, lng: 90.3200 },
    { name: "Gazipur", city: "Gazipur", lat: 23.9999, lng: 90.4203 },
    { name: "Chattogram city", city: "Chattogram", lat: 22.3569, lng: 91.7832 },
    { name: "Sylhet city", city: "Sylhet", lat: 24.8949, lng: 91.8687 },
    { name: "Rajshahi city", city: "Rajshahi", lat: 24.3745, lng: 88.6042 },
    { name: "Khulna city", city: "Khulna", lat: 22.8456, lng: 89.5403 },
    { name: "Mymensingh city", city: "Mymensingh", lat: 24.7471, lng: 90.4203 },
    { name: "Rangpur city", city: "Rangpur", lat: 25.7439, lng: 89.2752 }
  ],

  // Average rent per area and type (used for the "fair rent" hint)
  areaAverage: {
    "Bashundhara R/A": { seat: 5400, hostel: 6500, mess: 4300, flat: 18000 },
    "Kuril":           { seat: 4600, hostel: 5800, mess: 4000, flat: 15000 },
    "Dhanmondi":       { seat: 6500, hostel: 7500, mess: 5000, flat: 25000 },
    "Mohammadpur":     { seat: 4800, hostel: 5500, mess: 3800, flat: 16000 }
  },

  // Listings. mapX / mapY = position on the demo map (in %)
  listings: [
    {
      id: 1, title: "Seat in shared flat, Block C", area: "Bashundhara R/A", address: "Road 5, Block C",
      type: "seat", gender: "female", rent: 5500, distanceKm: 0.9, commute: "12 min walk",
      verified: true, seatsLeft: 1, totalSeats: 3, availableFrom: "1 December", gate: "11:00 PM",
      amenities: ["Wi-Fi", "Gas line", "Security guard", "CCTV", "Generator", "Attached bath"],
      advanceMonths: 2, owner: "Abdul Karim", ownerInitials: "AK", lastConfirmed: "3 days ago", visitedBy: 3,
      postedBy: "owner", mapX: 60, mapY: 34,
      description: "One seat in a 3-person room. Quiet building, 2 other NSU students. Kitchen shared with one other room."
    },
    {
      id: 2, title: "Girls’ hostel, Road 8", area: "Bashundhara R/A", address: "Road 8, Block D",
      type: "hostel", gender: "female", rent: 7000, distanceKm: 1.4, commute: "8 min by rickshaw",
      verified: true, seatsLeft: 4, totalSeats: 30, availableFrom: "Now", gate: "10:30 PM",
      amenities: ["Wi-Fi", "Meals included", "Security guard", "CCTV", "Generator", "Lift"],
      advanceMonths: 1, owner: "Hostel manager", ownerInitials: "HM", lastConfirmed: "Today", visitedBy: 7,
      postedBy: "owner", mapX: 30, mapY: 62,
      description: "Managed girls’ hostel with three meals a day, study room and laundry."
    },
    {
      id: 3, title: "Room share, Block F", area: "Bashundhara R/A", address: "Road 3, Block F",
      type: "seat", gender: "female", rent: 4800, distanceKm: 2.1, commute: "10 min by rickshaw",
      verified: true, seatsLeft: 1, totalSeats: 3, availableFrom: "15 December", gate: "11:30 PM",
      amenities: ["Wi-Fi", "Gas line", "Attached bath"],
      advanceMonths: 1, owner: "Posted by tenant: Nabila", ownerInitials: "NI", lastConfirmed: "1 week ago", visitedBy: 1,
      postedBy: "tenant", mapX: 66, mapY: 66,
      description: "Vacant seat posted by a current tenant. Two NSU students already living here."
    },
    {
      id: 4, title: "Mess seat, Jamuna Future Park side", area: "Kuril", address: "Kuril Chowrasta",
      type: "mess", gender: "male", rent: 4200, distanceKm: 2.6, commute: "15 min by bus",
      verified: true, seatsLeft: 2, totalSeats: 8, availableFrom: "Now", gate: "12:00 AM",
      amenities: ["Wi-Fi", "Meals included", "Gas line"],
      advanceMonths: 1, owner: "Rahim Uddin", ownerInitials: "RU", lastConfirmed: "5 days ago", visitedBy: 2,
      postedBy: "owner", mapX: 22, mapY: 30,
      description: "Student mess with a cook (bua) for two meals a day. Meal cost split monthly."
    },
    {
      id: 5, title: "Single room, Block G", area: "Bashundhara R/A", address: "Road 11, Block G",
      type: "seat", gender: "male", rent: 6200, distanceKm: 1.1, commute: "15 min walk",
      verified: true, seatsLeft: 1, totalSeats: 1, availableFrom: "1 January", gate: "No curfew",
      amenities: ["Wi-Fi", "Gas line", "Lift", "Generator"],
      advanceMonths: 2, owner: "Selina Haque", ownerInitials: "SH", lastConfirmed: "Yesterday", visitedBy: 4,
      postedBy: "owner", mapX: 44, mapY: 22,
      description: "Private single room in a family flat. Separate entrance."
    },
    {
      id: 6, title: "2-bed flat for students, Block D", area: "Bashundhara R/A", address: "Road 2, Block D",
      type: "flat", gender: "any", rent: 18000, distanceKm: 1.8, commute: "9 min by rickshaw",
      verified: false, seatsLeft: 4, totalSeats: 4, availableFrom: "1 December", gate: "No curfew",
      amenities: ["Gas line", "Lift", "Generator", "Security guard"],
      advanceMonths: 2, owner: "Abdul Karim", ownerInitials: "AK", lastConfirmed: "Today", visitedBy: 0,
      postedBy: "owner", mapX: 74, mapY: 44,
      description: "Whole flat with two bedrooms, suits a group of 3–4 students. Waiting for admin review."
    }
  ],

  // Upcoming visits for the logged-in student
  visits: [
    { day: "THU", date: 19, listingId: 1, time: "4:00 PM", status: "Accepted by owner" },
    { day: "SAT", date: 21, listingId: 2, time: "11:00 AM", status: "Waiting for owner" }
  ],

  // Roommate matches. score per factor is 0–100
  roommates: [
    { name: "Rafia Ahmed", initials: "RA", uni: "NSU · CSE · 3rd year", score: 87, note: "Has a seat in Block C, Bashundhara", avatar: "",
      factors: [["Area", ], ["Gender", ], ["Budget", ]] },
    { name: "Nabila Islam", initials: "NI", uni: "NSU · EEE · 2nd year", score: 81, note: "Looking for a place with 1–2 others", avatar: "dark",
      factors: [["Area", ], ["Gender", ], ["Budget", ]] },
    { name: "Tasnim Rahman", initials: "TR", uni: "NSU · BBA · 1st year", score: 72, note: "Has a seat in Block C, Bashundhara", avatar: "soft",
      factors: [["Area", ], ["Gender", ], ["Budget", ]] },
    { name: "Mehjabin Sultana", initials: "MS", uni: "NSU · Architecture · 4th year", score: 64, note: "Has a room in Block F", avatar: "",
      factors: [["Area", ], ["Gender", ], ["Budget", ]] },
  ],

  myPreferences: ["Area","Budget ৳4,000–6,000", "Female roommates only"],

  // Rent invoices for the tenant
  invoices: [
    { month: "December", id: "INV-2026-1205", amount: 5500, status: "due", due: "5 December" },
    { month: "November", id: "INV-2026-1105", amount: 5500, status: "paid", paidOn: "3 Nov" },
    { month: "October", id: "INV-2026-1005", amount: 5500, status: "paid", paidOn: "4 Oct" },
    { month: "September", id: "INV-2026-0905", amount: 5500, status: "paid", paidOn: "2 Sep" },
    { month: "August (move-in)", id: "INV-2026-0801", amount: 16500, status: "paid", paidOn: "1 Aug" }
  ],
  flatmates: [
    { name: "You", share: 5500, paid: false },
    { name: "Rafia Ahmed", share: 5500, paid: true },
    { name: "Tasnim Rahman", share: 5500, paid: true }
  ],
  // Shared mess expenses (split equally between the 3 flatmates)
  expenses: [
    { what: "Bazar", paidBy: "Rafia Ahmed", amount: 2400 },
    { what: "Wi-Fi", paidBy: "You", amount: 1050 },
    { what: "Gas cylinder", paidBy: "Tasnim Rahman", amount: 1450 }
  ],

  // Complaints from the tenant. step: 1 Submitted, 2 In progress, 3 Resolved
  complaints: [
    { title: "Bathroom tap leaking", category: "Water", raised: "14 Nov", step: 2,
      update: "Plumber is booked for Wednesday morning.", updateDate: "15 Nov" },
    { title: "Wi-Fi router not working", category: "Internet", raised: "2 Nov", step: 3, fixedIn: "1 day" },
    { title: "Corridor light broken", category: "Safety", raised: "20 Oct", step: 3, fixedIn: "2 days" }
  ],

  // Conversations for the messages page
  conversations: [
    { id: "c1", name: "Abdul Karim", initials: "AK", avatar: "dark", role: "Owner · Block C", about: "Seat in shared flat, Block C", listingId: 1, time: "9:42 PM", unread: 0,
      messages: [
        { from: "me", text: "Hello! Is the seat still available from December? Can I visit this week?" },
        { from: "them", text: "Yes, one seat is free from 1 December. I accepted your visit request." },
        { from: "them", text: "Thursday 4 PM works. Ask for the guard at the gate, he will show you up." }
      ] },
    { id: "c2", name: "Rafia Ahmed", initials: "RA", avatar: "", role: "Roommate match · 87%", about: "Roommate match", time: "8:15 PM", unread: 2,
      messages: [
        { from: "them", text: "Hi! I saw we’re an 87% match. I live in Block C." },
        { from: "them", text: "Do you cook or eat at the mess?" }
      ] },
    { id: "c3", name: "Hostel manager", initials: "HM", avatar: "soft", role: "Owner · Girls’ hostel, Road 8", about: "Girls’ hostel, Road 8", listingId: 2, time: "Mon", unread: 0,
      messages: [
        { from: "me", text: "Are meals included in the rent?" },
        { from: "them", text: "Meals are included in the rent." }
      ] }
  ],

  // Owner side
  ownerRequests: [
    { initials: "BS", avatar: "", name: "Brooklyn Simmons", kind: "Booking", detail: "Block C seat · from 1 Dec · NSU verified" },
    { initials: "NI", avatar: "dark", name: "Nabila Islam", kind: "Visit", detail: "Block F room · Sat 21 Nov, 11:00 AM" },
    { initials: "TR", avatar: "soft", name: "Tasnim Rahman", kind: "Complaint", detail: "Block C · Bathroom tap leaking · In progress" }
  ],
  ownerProperties: [
    { name: "Shared flat, Block C", seats: "2 of 3", status: "Active", confirmed: "3 days ago" },
    { name: "Room share, Block F", seats: "3 of 4", status: "Needs confirming", confirmed: "27 days ago" },
    { name: "Family flat, Block D", seats: "3 of 3", status: "Pending review", confirmed: "Today" }
  ],
  ownerEarnings: [ ["Aug", 38000], ["Sep", 44000], ["Oct", 44000], ["Nov", 44000] ],

  // Admin side
  verifyQueue: [
    { title: "Family flat, Block D", where: "Bashundhara · submitted today", owner: "Abdul Karim", phoneOk: true, rent: 18000, checks: "Photos unique · rent normal", risky: false },
    { title: "Single room, Block J", where: "Bashundhara · submitted yesterday", owner: "New owner", phoneOk: false, rent: 2500, checks: "Rent far below area average · photo used in another listing", risky: true },
    { title: "Girls’ hostel, Road 3", where: "Bashundhara · submitted 2 days ago", owner: "Hostel manager", phoneOk: true, rent: 6500, checks: "Photos unique · rent normal", risky: false }
  ],
  reports: [
    { quote: "Asked for advance before visit", listing: "Single room, Block J", by: "reported by 2 students", action: "Remove listing" },
    { quote: "Photos don’t match the room", listing: "Mess seat, Kuril", by: "reported by 1 student after a visit", action: "Ask owner" }
  ]
};
