// Script. Every line is original. v = voice, e = emotion for the voice engine, s = what is spoken when it differs from the caption.
export const PLACE = { // real places, lat lon
  gandhi: [12.9451, 77.5716, 'Gandhi Bazaar', 'ಗಾಂಧಿ ಬಜಾರ್'], jay4: [12.9285, 77.5832, 'Jayanagar 4th Block', 'ಜಯನಗರ'], mall8: [12.9981, 77.5711, 'Malleshwaram 8th Cross', 'ಮಲ್ಲೇಶ್ವರಂ'], ground: [13.0041, 77.5695, 'Malleshwaram Ground', 'ಮೈದಾನ'], silk: [12.9176, 77.6233, 'Silk Board', 'ಸಿಲ್ಕ್ ಬೋರ್ಡ್'], kora: [12.9344, 77.6113, 'Koramangala', 'ಕೋರಮಂಗಲ'], mg: [12.9753, 77.6062, 'MG Road', 'ಎಂ.ಜಿ. ರೋಡ್'], indira: [12.9716, 77.6412, 'Indiranagar', 'ಇಂದಿರಾನಗರ'], vidhana: [12.9790, 77.5919, 'Vidhana Soudha', 'ವಿಧಾನ ಸೌಧ'], lal: [12.9548, 77.5852, 'Lalbagh Gate', 'ಲಾಲ್‌ಬಾಗ್'], majestic: [12.9770, 77.5722, 'Majestic', 'ಮೆಜೆಸ್ಟಿಕ್'], orr: [12.9255, 77.6760, 'Outer Ring Road', 'ಔಟರ್ ರಿಂಗ್ ರೋಡ್'], ecity: [12.8456, 77.6600, 'Electronic City', 'ಎಲೆಕ್ಟ್ರಾನಿಕ್ ಸಿಟಿ'], lalw: [12.9500, 77.5795, 'Lalbagh West Gate', 'ಲಾಲ್‌ಬಾಗ್ ಪಶ್ಚಿಮ ದ್ವಾರ'], madi: [12.9222, 77.6172, 'Madiwala', 'ಮಡಿವಾಳ'], south: [12.9369, 77.5800, 'South End Circle', 'ಸೌತ್ ಎಂಡ್'], pillar: [12.9430, 77.5852, 'Ashoka Pillar', 'ಅಶೋಕ ಪಿಲ್ಲರ್'], ibl: [12.9214, 77.6655, 'Iblur', 'ಇಬ್ಬಲೂರು'], church: [12.9748, 77.6040, 'Church Street', 'ಚರ್ಚ್ ಸ್ಟ್ರೀಟ್'],
};
export const WHO = { anna: ['Reddy Anna', '#e9b949', '☕'], chintu: ['Chintu', '#5ad1ff', '🎧'], rocky: ['Rocky, 4th Block', '#ff5d73', '🛵'], aunty: ['PG Aunty', '#ff9ed8', '🔑'], cop: ['Basavaraj', '#c9a26b', '🧾'], techie: ['Aditya', '#8be28b', '💻'], nagesh: ['Broker Nagesh', '#ffd166', '🏢'], manja: ['Manja', '#7ddc6f', '🛺'], me: ['Amogh', '#a9dcae', '🎧'] };
const L = (id, w, t, e = '', s = null) => ({ id, w, t, e, s });
export const M = [
  { id: 'boni', at: 'gandhi', hour: 7.6, sky: { cloud: .35, rain: 0, wind: .3, storm: 0 }, icon: '🌅', title: 'ಬೋಣಿ', sub: 'First ride of the day',
    intro: [L('b1', 'techie', 'Boss, Lalbagh? Meter?', 'happy')], haggle: 1, from: 'gandhi', to: 'lalw',
    ride: [L('b2', 'techie', 'I left Pune for the weather, bro. Now I live inside a signal.', ''), L('b3', 'techie', 'My company said office is ten minutes from home. They did not say which year.', 'sad'), L('b4', 'techie', 'Is that a pothole or a swimming pool society?', 'fear')],
    out: [L('b5', 'techie', 'Five stars, boss. One star less for my spine.', 'happy')] },
  { id: 'note', at: 'mall8', hour: 16.4, sky: { cloud: .5, rain: 0, wind: .4, storm: 0 }, icon: '🎙️', title: 'ವಾಯ್ಸ್ ನೋಟ್', sub: 'Chintu has a gang war at five',
    note: [L('n1', 'chintu', 'Ra, listen ra. Today evening, Malleshwaram ground. You come with your full gang ra. I will come with one person only.', 'anger'), L('n2', 'chintu', 'I have one Anna on my side ra. Reddy Anna. You know who is Reddy Anna? Even Google Maps asks HIM for directions ra!', 'anger'), L('n3', 'chintu', 'Wait. Mummy is calling. I will continue the threat after tiffin.', 'fear')],
    intro: [L('n4', 'chintu', 'Auto! Ground, fast ra! Gang war is there. Can you give student concession?', 'happy')], from: 'mall8', to: 'ground',
    ride: [L('n5', 'chintu', 'Rocky from Jayanagar said he will bring four Boleros. Four! His own cycle has no brakes, ra.', ''), L('n6', 'manja', 'And your Reddy Anna, you have met him?', ''), L('n7', 'chintu', 'He viewed my status. Once. That is a relationship, ra.', 'happy')],
    out: [L('n8', 'chintu', 'Nobody is here only! Anna, do one thing. Go and bring Reddy Anna. He said five minutes.', 'sad')] },
  { id: 'five', at: 'silk', hour: 17.35, sky: { cloud: .6, rain: 0, wind: .3, storm: 0 }, icon: '⏱️', title: 'ಐದು ನಿಮಿಷ', sub: 'Find Reddy Anna. He is five minutes away.', jam: 1,
    note: [L('f1', 'anna', 'Hello, thamma. Reddy Anna speaking. I am just five minutes away. I have been five minutes away since Tuesday.', '')],
    intro: [L('f2', 'anna', 'My Fortuner is stuck, thamma. The indicator is still on from last year. I will sit in your auto. Only two people have seen me sit in an auto. Both are now very good friends.', '')], from: 'silk', to: 'madi', hero: 'anna',
    ride: [L('f3', 'anna', 'People say, Anna, finish him. I always finish him. Then I order one more. Filter coffee, thamma. What did you think?', ''), L('f4', 'anna', 'In this city, nobody needs a gangster. Traffic is there, no?', ''), L('f5', 'anna', 'Gently on that speed breaker. I have a reputation, and a slip disc.', 'fear'), L('f6', 'anna', 'My rivals wanted to ambush me at Silk Board. They are still there. Their children go to school there.', '')],
    out: [L('f7', 'anna', 'Good driving. If anybody troubles you, tell my name. If nobody troubles you, also tell. Slowly brand will build.', 'happy')] },
  { id: 'bytwo', at: 'gandhi', hour: 6.9, sky: { cloud: .4, rain: 0, wind: .2, storm: 0 }, icon: '☕', title: 'ಬೈ-ಟು', sub: 'Anna does nothing before coffee',
    intro: [L('y1', 'anna', 'War can wait. Decoction cannot. Take me where they do not say latte.', '')], from: 'gandhi', to: 'south', hero: 'anna',
    ride: [L('y2', 'anna', 'One coffee, two tumblers. This is called by-two. Whole United Nations could learn.', ''), L('y3', 'anna', 'A man once served me instant coffee. I did not shout. I just looked at the cup. He became a dentist.', '')],
    out: [L('y4', 'anna', 'Aaah. Now I can forgive forty percent of people.', 'happy')] },
  { id: 'work', at: 'jay4', hour: 11.2, sky: { cloud: .3, rain: 0, wind: .4, storm: 0 }, icon: '🐄', title: 'ಒಂದು ಸಣ್ಣ ಕೆಲಸ', sub: 'One small work',
    note: [L('w1', 'nagesh', 'Sir, superb site! Lake facing! If you face the other way, there was a lake!', 'happy')],
    intro: [L('w2', 'anna', 'One small work, thamma. Some people are sitting on my site from morning. They are not answering. They are only chewing.', 'anger')], from: 'jay4', to: 'pillar', hero: 'anna', cows: 1,
    ride: [L('w3', 'anna', 'I told them politely. I told them strictly. One of them licked my hand.', 'sad'), L('w4', 'anna', 'Everyone in my line of business wants land. These people just sat, and it became theirs. Professionals.', '')],
    out: [L('w5', 'anna', 'See. Cows. They have more boys than Rocky.', '')] },
  { id: 'rain', at: 'orr', hour: 17.8, sky: { cloud: .97, rain: 1, wind: .8, storm: 1 }, icon: '🌧️', title: 'ಮಳೆ', sub: 'Two minutes of rain', jam: 1,
    note: [L('r1', 'aunty', 'It is raining so no water today. Tanker is stuck in the water. Rent is still first of the month.', 'anger')],
    intro: [L('r2', 'techie', 'Boss! Stand-up is in ten minutes! Can this auto swim?', 'fear')], from: 'orr', to: 'ibl',
    ride: [L('r3', 'techie', 'Sorry team, I am in low network area. No, not hills. Outer Ring Road.', ''), L('r4', 'manja', 'Sir, lift your bag. Swimming lesson is starting.', 'happy'), L('r5', 'techie', 'My manager says work from office for collaboration. I am collaborating with a frog.', 'sad')],
    out: [L('r6', 'techie', 'You are not an auto driver, boss. You are the navy.', 'happy')] },
  { id: 'scene', at: 'mall8', hour: 17.5, sky: { cloud: .45, rain: 0, wind: .3, storm: 0 }, icon: '💥', title: 'ಸೀನ್', sub: 'The gang war of Malleshwaram ground',
    note: [L('s1', 'rocky', 'Chintu! I am coming with four Boleros full of boys! Reddy Anna also will run!', 'anger'), L('s2', 'rocky', 'Okay, Boleros are at service centre. We are coming on one scooter. But full anger is there!', '')],
    intro: [L('s3', 'anna', 'Drive slowly, thamma. A legend should arrive late.', '')], from: 'mall8', to: 'ground', hero: 'anna',
    ride: [L('s4', 'anna', 'These children wanted to see me pop someone. So I have brought something to pop.', ''), L('s5', 'manja', 'Anna. What is in the packet?', 'fear'), L('s6', 'anna', 'Balloon, thamma. It is somebody\'s birthday, always.', 'happy')],
    out: [L('s7', 'anna', 'Both of you, shake hands. By-two coffee for everybody. Scene is over.', ''), L('s8', 'chintu', 'Anna, one selfie?', 'happy'), L('s9', 'anna', 'Five minutes.', '')], finale: 1 },
];
export const CHAT = { // ordinary passengers
  hail: [L('h1', 'p1', 'Auto! Koramangala, by meter?'), L('h2', 'p2', 'Bhaiya... sorry, Anna! Will you come?'), L('h3', 'p3', 'App is showing eighty nine rupees only, boss.')],
  yes: [L('k1', 'p1', 'One and half? It is not even night!', 'anger'), L('k2', 'p2', 'Okay okay. I am late from yesterday.', ''), L('k3', 'p3', 'Fine. But I will tell my roommate about this.', 'sad')],
  no: [L('k4', 'p1', 'For that money I can buy the auto, boss!', 'anger'), L('k5', 'p2', 'I will walk. Walking is faster only.', '')],
  ride: [L('c1', 'p1', 'I paid eleven months advance for one room and a view of another room.', 'sad'), L('c2', 'p2', 'Google says twelve minutes. Google is also from outside, no?', ''), L('c3', 'p3', 'I came here for two years. That was in two thousand nine.', ''), L('c4', 'p2', 'They dug this road, closed it, and dug it again to check.', 'anger'), L('c5', 'p1', 'Weather is nice, no? That is all we have. Weather.', 'happy'), L('c6', 'p3', 'My gym is five hundred metres away. By the time I reach, I have become fit.', '')],
  end: [L('e1', 'p1', 'Change is there? For five hundred?', ''), L('e2', 'p2', 'Payment done. Wait. It is loading. Wait.', ''), L('e3', 'p3', 'Thanks, Anna. Come tomorrow also.', 'happy')],
  crash: [L('x1', 'manja', 'Guru! Eyes are there or only spectacles?', 'anger'), L('x2', 'manja', 'It was like that only when I came.', ''), L('x3', 'manja', 'Swalpa adjust maadi, sir!', '')],
  cop: [L('q1', 'cop', 'Side, side. Licence, insurance, emission, and horoscope.', ''), L('q2', 'cop', 'Total fine is more than your vehicle. Shall I keep the vehicle and give you change?', 'happy')],
  radio: [L('d1', 'rj', 'Good morning Bengaluru! You are listening to Radio Swalpa, ninety eight point four. If you are at Silk Board, we will be here tomorrow also.', 'happy'), L('d2', 'rj', 'Weather update. All four seasons are expected before lunch. Carry a sweater, an umbrella, and one lemon.', 'happy'), L('d3', 'rj', 'Lost and found. One man has lost his patience near Marathahalli. If found, please return by-two.', '')],
};
// Amogh, who built all this, walks around inside it
export const ME = {
  walk: [L('z1', 'me', 'Cool cool cool cool cool cool cool.', '', 'Cool, cool, cool, cool, cool, cool, cool.'), L('z3', 'me', 'Fur. Fur. Fur.', '', 'Fir. Fir. Fir.'), L('z2', 'me', 'Cool shit.', 'happy'), L('z13', 'me', 'I am not lost. I am open world.'), L('z6', 'me', 'I built this whole city. Still no parking. Fur.'), L('z4', 'me', 'Cool cool cool. No doubt, no doubt.', '', 'Cool, cool, cool. No doubt, no doubt.'), L('z7', 'me', 'Cool shit. That pothole has its own pin code.', 'happy'), L('z5', 'me', 'Noice.', 'happy', 'Noyce!'), L('z8', 'me', 'My own game, and I am stuck in traffic. Cool cool cool cool.', '', 'My own game, and I am stuck in traffic. Cool, cool, cool, cool.'), L('z11', 'me', 'Reddy Anna said five minutes? Fur?'), L('z12', 'me', 'Smort.', '', 'Smort!')],
  honk: [L('z9', 'me', 'Bro. You honked at the developer.')],
  hop: [L('z10', 'me', 'Bro. You nearly parked on the guy who built you. Cool cool cool.', '', 'Bro. You nearly parked on the guy who built you. Cool, cool, cool.')],
  roof: [L('z14', 'me', 'Best seat in the city. Cool shit.', 'happy')],
};
export const lines = () => { const o = []; for (const m of M) for (const k of ['note', 'intro', 'ride', 'out']) for (const l of m[k] || []) o.push(l); for (const k in CHAT) o.push(...CHAT[k]); for (const k in ME) o.push(...ME[k]); return o; };
