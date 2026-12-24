// Example content for the public demo. People and games are made up and always
// shown with the label "Beispiel". The places are real public sports grounds or squares.

const place = (placeName, address, city, lat, lng) => ({ placeName, address, city, countryCode: 'DE', lat, lng });

const PLACES = {
  uni: place('Basketballplatz Uni', 'Gottlieb-Daimler-Straße 1, 67663 Kaiserslautern', 'Kaiserslautern', 49.4245, 7.7529),
  volkspark: place('Volkspark Kaiserslautern', 'Entersweilerstraße, 67657 Kaiserslautern', 'Kaiserslautern', 49.4463, 7.7921),
  luisenpark: place('Luisenpark', 'Theodor-Heuss-Anlage 2, 68165 Mannheim', 'Mannheim', 49.4826, 8.4957),
  steg: place('Eiserner Steg', 'Mainkai, 60311 Frankfurt am Main', 'Frankfurt am Main', 50.1068, 8.6834),
  mauerpark: place('Mauerpark', 'Bernauer Straße 63, 13355 Berlin', 'Berlin', 52.5403, 13.4025),
};

/** The people behind the examples. They cannot sign in and never get email. */
export const DEMO_CAST = ['Lena Vogt', 'Jonas Keller', 'Amira Haddad', 'Tim Brandt', 'Sofia Marino', 'Emre Yildiz', 'Clara Neumann', 'Noah Fischer'];

/** The city and sports a demo visitor's profile starts with. */
export const DEMO_PROFILE = { name: 'Demo Gast', city: 'Kaiserslautern', sports: ['basketball', 'football'] };

/**
 * Public examples in discovery. Weekday 1 = Monday … 7 = Sunday; the next one is
 * created when the last is over. `going`: indexes into DEMO_CAST, the first organizes.
 */
export const DEMO_EVENTS = [
  { key: 'kick', title: 'Feierabend-Kick im Volkspark', sport: 'football', description: 'Lockeres 5 gegen 5. Wer zum ersten Mal kommt, ist genauso willkommen.', bring: 'Helles und dunkles Shirt', place: PLACES.volkspark, weekday: 3, startTime: '18:30', durationMin: 90, maxParticipants: 14, level: 'all', going: [1, 3, 5, 7, 0] },
  { key: 'lauf', title: 'Lockerer Lauf am Main', sport: 'running', description: '8 km in ruhigem Tempo. Wir warten aufeinander.', place: PLACES.steg, weekday: 6, startTime: '09:30', durationMin: 60, maxParticipants: 20, level: 'beginner', going: [6, 4, 2] },
  { key: 'streetball', title: 'Streetball 3 gegen 3', sport: 'basketball', description: 'Wir spielen kurze Runden, das Team bleibt beim Gewinnen auf dem Platz.', bring: 'Wasser', place: PLACES.mauerpark, weekday: 5, startTime: '17:00', durationMin: 120, maxParticipants: 12, level: 'intermediate', going: [2, 5, 1, 4, 7, 3] },
  { key: 'frisbee', title: 'Ultimate Frisbee für Neugierige', sport: 'frisbee', description: 'Regeln erklären wir vor Ort in fünf Minuten.', place: PLACES.luisenpark, weekday: 7, startTime: '14:00', durationMin: 120, maxParticipants: 16, level: 'all', going: [0, 6, 7, 2] },
];

/**
 * Private copies every demo visitor gets, so visitors never see or disturb each
 * other. `inDays` counts from the visit. `me`: the visitor's part in it.
 */
export const DEMO_GROUPS = [
  { name: 'Basketball am Uni-Platz', sport: 'basketball', description: 'Jede Woche 3 gegen 3 oder 5 gegen 5, je nachdem wie viele kommen.', bring: 'Hallenschuhe bei Regen', place: PLACES.uni, inDays: 2, startTime: '19:00', durationMin: 120, maxParticipants: 12, minPlayers: 6, people: [2, 5, 1, 4, 7, 3], going: [2, 5, 1, 4], me: 'asked' },
  { name: 'Feierabendrunde', sport: 'football', description: 'Du organisierst diese Runde: erinnern, absagen, Leute verwalten.', place: PLACES.volkspark, inDays: 4, startTime: '18:00', durationMin: 90, maxParticipants: 10, minPlayers: 6, people: [1, 3, 5, 0, 6, 7], going: [1, 3, 0], me: 'organizer' },
];
