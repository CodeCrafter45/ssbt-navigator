const APP_CONFIG = {
  campusCenter: [21.0142, 75.5028],
  defaultZoom: 17,
  campusBounds: [
    [21.0127, 75.5009],
    [21.0158, 75.5042],
  ],
  walkingSpeedMetersPerMinute: 78,
  defaultStartId: 19,
};

const CATEGORY_META = {
  Academic: { color: "#E91E8C", badge: "Academic" },
  Labs: { color: "#9C27B0", badge: "Labs" },
  Food: { color: "#4CAF50", badge: "Food" },
  Hostels: { color: "#FF9800", badge: "Hostels" },
  Spiritual: { color: "#F44336", badge: "Spiritual" },
  Facilities: { color: "#00BCD4", badge: "Facilities" },
};

const CATEGORY_ORDER = ["Academic", "Labs", "Food", "Hostels", "Spiritual", "Facilities"];

const LOCATIONS = [
  { id: 1, name: "Main Building", category: "Academic", emoji: "🏛", color: "#E91E8C", lat: 21.01470, lng: 75.50290, description: "Main academic and administrative block with classrooms, seminar halls and department access.", image: "https://images.unsplash.com/photo-1562774053-701939374585?w=600", routeNodeId: "main-building" },
  { id: 2, name: "Library", category: "Academic", emoji: "📚", color: "#E91E8C", lat: 21.01476326173046, lng: 75.50291959177879, description: "Library inside the main academic building, based on the actual mapped campus location you shared.", image: "https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=600", routeNodeId: "library" },
  { id: 3, name: "Lecture Hall Complex", category: "Academic", emoji: "🏫", color: "#E91E8C", lat: 21.01448, lng: 75.50268, description: "Large classrooms and seminar halls for all branches.", image: "https://images.unsplash.com/photo-1580582932707-520aed937b7b?w=600", routeNodeId: "lecture-hall" },
  { id: 4, name: "Electrical & IT Dept", category: "Academic", emoji: "💡", color: "#E91E8C", lat: 21.01438, lng: 75.50305, description: "Electrical Engineering and IT department offices.", image: "https://images.unsplash.com/photo-1518770660439-4636190af475?w=600", routeNodeId: "electrical-it" },
  { id: 5, name: "Temple", category: "Spiritual", emoji: "🛕", color: "#F44336", lat: 21.01510, lng: 75.50210, description: "Temple visible on the real campus map you shared, near the lawn side of campus.", image: "https://images.unsplash.com/photo-1609920658906-8223bd289001?w=600", routeNodeId: "temple" },
  { id: 6, name: "Basketball Court", category: "Facilities", emoji: "🏀", color: "#00BCD4", lat: 21.014530455758756, lng: 75.5025327676404, description: "Basketball court next to the main building, based on your real campus screenshot.", image: "https://images.unsplash.com/photo-1546519638-68e109498ffc?w=600", routeNodeId: "basketball-court" },
  { id: 7, name: "Lawn", category: "Facilities", emoji: "🌿", color: "#00BCD4", lat: 21.01532143876781, lng: 75.50287065629057, description: "SSBT lawn area near the upper side of the main building block.", image: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=600", routeNodeId: "lawn" },
  { id: 8, name: "Main Canteen", category: "Food", emoji: "🍽", color: "#4CAF50", lat: 21.01500, lng: 75.50238, description: "One of the campus canteens serving students near the front side of campus.", image: "https://images.unsplash.com/photo-1567521464027-f127ff144326?w=600", routeNodeId: "main-canteen" },
  { id: 9, name: "Back Canteen", category: "Food", emoji: "🥘", color: "#4CAF50", lat: 21.012973893827507, lng: 75.50250950334834, description: "Back canteen at the actual campus position you provided.", image: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600", routeNodeId: "back-canteen" },
  { id: 10, name: "Boys Hostel", category: "Hostels", emoji: "🏠", color: "#FF9800", lat: 21.01234099539812, lng: 75.50277464038544, description: "Boys hostel at the real mapped location you shared.", image: "https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=600", routeNodeId: "boys-hostel" },
  { id: 11, name: "Girls Hostel", category: "Hostels", emoji: "🏡", color: "#FF9800", lat: 21.01345, lng: 75.50168, description: "Girls hostel with round-the-clock security and warden.", image: "https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=600", routeNodeId: "girls-hostel" },
  { id: 12, name: "Stationery & Xerox", category: "Facilities", emoji: "📝", color: "#00BCD4", lat: 21.01488, lng: 75.50258, description: "Student service point for stationery, xerox and basic printing needs.", image: "https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?w=600", routeNodeId: "stationery" },
  { id: 13, name: "Sports Ground", category: "Facilities", emoji: "⚽", color: "#00BCD4", lat: 21.01328, lng: 75.50278, description: "Playing ground visible on the real campus map beside the main block area.", image: "https://images.unsplash.com/photo-1556056504-5c7696c4c28d?w=600", routeNodeId: "sports-ground" },
  { id: 19, name: "Main Gate", category: "Facilities", emoji: "🚪", color: "#00BCD4", lat: 21.01528, lng: 75.50248, description: "Main entrance on Dhule Road with security cabin.", image: "https://images.unsplash.com/photo-1562516710-71-b77a2b?w=600", routeNodeId: "main-gate" },
];

const ROUTE_NODES = {
  "main-gate": { id: "main-gate", name: "Main Gate", lat: 21.01528, lng: 75.50248 },
  "main-canteen": { id: "main-canteen", name: "Main Canteen", lat: 21.01500, lng: 75.50238 },
  "admin-court": { id: "admin-court", name: "Admin Court", lat: 21.01488, lng: 75.50274 },
  "stationery": { id: "stationery", name: "Stationery & Xerox", lat: 21.01488, lng: 75.50258 },
  "main-building": { id: "main-building", name: "Main Building", lat: 21.01470, lng: 75.50290 },
  "library": { id: "library", name: "Library", lat: 21.01476326173046, lng: 75.50291959177879 },
  "lecture-hall": { id: "lecture-hall", name: "Lecture Hall Complex", lat: 21.01448, lng: 75.50268 },
  "electrical-it": { id: "electrical-it", name: "Electrical & IT Dept", lat: 21.01438, lng: 75.50305 },
  "temple": { id: "temple", name: "Temple", lat: 21.01510, lng: 75.50210 },
  "basketball-court": { id: "basketball-court", name: "Basketball Court", lat: 21.014530455758756, lng: 75.5025327676404 },
  "lawn": { id: "lawn", name: "Lawn", lat: 21.01532143876781, lng: 75.50287065629057 },
  "back-canteen": { id: "back-canteen", name: "Back Canteen", lat: 21.012973893827507, lng: 75.50250950334834 },
  "boys-hostel": { id: "boys-hostel", name: "Boys Hostel", lat: 21.01234099539812, lng: 75.50277464038544 },
  "girls-hostel": { id: "girls-hostel", name: "Girls Hostel", lat: 21.01345, lng: 75.50168 },
  "sports-ground": { id: "sports-ground", name: "Sports Ground", lat: 21.01328, lng: 75.50278 },
};

const ROUTE_EDGES = [
  { from: "main-gate", to: "main-canteen", instruction: "From the SSBT main gate on Dhule Road, follow the front road toward the main canteen side." },
  { from: "main-gate", to: "admin-court", instruction: "Enter through the main gate and continue straight into the central academic court." },
  { from: "admin-court", to: "stationery", instruction: "Take the student-services side path toward the stationery and xerox corner." },
  { from: "admin-court", to: "main-building", instruction: "Cross the front court and head into the main building forecourt." },
  { from: "main-building", to: "library", instruction: "The library is inside the main building, as shown on the real campus map you shared." },
  { from: "main-building", to: "lecture-hall", instruction: "Keep to the left side of the main block to reach the lecture hall complex." },
  { from: "main-building", to: "basketball-court", instruction: "Move along the side of the main block to reach the basketball court." },
  { from: "main-building", to: "electrical-it", instruction: "Move east from the main block along the department-side path toward Electrical and IT." },
  { from: "main-building", to: "lawn", instruction: "Walk toward the upper side of the main block to reach the lawn area." },
  { from: "lawn", to: "temple", instruction: "The temple is beside the lawn-side road on the upper campus side." },
  { from: "basketball-court", to: "sports-ground", instruction: "Move west from the basketball court toward the playing ground." },
  { from: "electrical-it", to: "boys-hostel", instruction: "Follow the road down from the Electrical and IT side toward Boys Hostel." },
  { from: "boys-hostel", to: "back-canteen", instruction: "Continue along the inner campus road from Boys Hostel to the back canteen." },
  { from: "boys-hostel", to: "girls-hostel", instruction: "Use the hostel-side connection between the boys and girls hostels." },
  { from: "sports-ground", to: "boys-hostel", instruction: "Walk along the west-side internal road from the playing ground toward Boys Hostel." },
];

const CAMPUS_NOTICES = [
  { tone: "green", title: "Library location corrected", text: "Library coordinates were updated using the real SSBT COET map you shared.", time: "Map Updated" },
  { tone: "orange", title: "Back canteen corrected", text: "Back canteen and boys hostel positions now follow your actual campus coordinates.", time: "Map Updated" },
  { tone: "red", title: "Removed wrong places", text: "ATM, open air theater, workshop, lab blocks, medical facility and computer center were removed from the map.", time: "Map Updated" },
  { tone: "blue", title: "Added real mapped spots", text: "Basketball court, lawn and temple were added using the actual SSBT campus screenshots.", time: "Map Updated" },
];

window.APP_DATA = {
  APP_CONFIG,
  CATEGORY_META,
  CATEGORY_ORDER,
  LOCATIONS,
  ROUTE_NODES,
  ROUTE_EDGES,
  CAMPUS_NOTICES,
};
