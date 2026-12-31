// দশটা আলাদা ম্যাপের নকশা। nodes: [x, z, ব্যাসার্ধ, উচ্চতা] | edges: [a, b, অর্ধ-প্রস্থ]
// zones: যে নোডে যুদ্ধ হয়, waves = শত্রুর ঢেউ। R=রোনিন S=শিনোবি H=ভারী P=বর্শা A=তীরন্দাজ Y=ইয়োকাই B=পশু
export const LEVELS = [
  { // ১. গ্রাম: আঁকাবাঁকা রাস্তা, পাশের গলি
    theme: 'village', sky: [0x05070f, 0x2a1a1c], fog: [0x141019, 0.022], sun: [0x8fa8ff, 1.0, -30, 50, -10], hemi: [0x41527a, 0x24150f, 0.9], weather: 'rain', ground: 'cobble', floor: 'dirt', lightning: true,
    nodes: [[0, 0, 9, 0], [4, 30, 11, 0], [-16, 52, 12, 0], [-8, 84, 11, 0], [20, 98, 13, 0], [22, 130, 12, 0], [-42, 50, 7, 0]],
    edges: [[0, 1, 4], [1, 2, 3.6], [2, 3, 3.6], [3, 4, 4], [4, 5, 4], [2, 6, 2.2]],
    zones: [{ n: 1, waves: ['RR', 'RRR'] }, { n: 2, waves: ['RRS', 'RAR'] }, { n: 3, waves: ['RRSS'] }, { n: 4, waves: ['RRA', 'HRR'] }, { n: 5, waves: ['RSAR', 'HSS'] }],
    rescue: [[2, 'villager'], [3, 'villager'], [4, 'villager']], secret: 6, exit: 5
  },
  { // ২. বাঁশবন: S-আকৃতির সরু পথ
    theme: 'bamboo', sky: [0x8fa9a4, 0xe0c9a2], fog: [0x93aaa0, 0.034], sun: [0xffdcae, 2.0, 40, 30, 20], hemi: [0xcfe6de, 0x33402c, 1.0], weather: 'mist', ground: 'dirt', floor: 'dirt',
    nodes: [[0, 0, 8, 0], [-20, 26, 10, 0], [2, 50, 9, 0], [26, 70, 11, 1], [8, 96, 10, 1.5], [-24, 112, 10, 1], [-10, 148, 17, 2], [48, 62, 7, 2]],
    edges: [[0, 1, 2.8], [1, 2, 2.6], [2, 3, 2.8], [3, 4, 2.6], [4, 5, 2.8], [5, 6, 3.5], [3, 7, 2]],
    zones: [{ n: 1, waves: ['RRS', 'SSR'] }, { n: 3, waves: ['RRA', 'SSS'] }, { n: 4, waves: ['PPR'] }, { n: 5, waves: ['SSSS', 'HRR'] }, { n: 6, boss: 'genzo' }],
    secret: 7, exit: 6
  },
  { // ৩. বন্দর ও দীর্ঘ সেতু
    theme: 'river', sky: [0x121a2a, 0x5a4a52], fog: [0x283040, 0.016], sun: [0x9fb4d8, 1.4, -40, 25, 30], hemi: [0x6b7fa8, 0x222018, 1.0], weather: 'storm', ground: 'wood', floor: 'water', lightning: true,
    nodes: [[0, 0, 11, 0], [-18, 24, 12, 0], [2, 46, 10, 0], [2, 74, 8, 2], [2, 104, 9, 2.6], [2, 134, 8, 2], [2, 162, 14, 0], [24, 38, 7, 0]],
    edges: [[0, 1, 3], [1, 2, 3], [2, 3, 3.2], [3, 4, 3.2], [4, 5, 3.2], [5, 6, 3.2], [2, 7, 1.8]],
    zones: [{ n: 1, waves: ['RRA', 'RSS'] }, { n: 2, waves: ['PPA', 'RRH'] }, { n: 3, waves: ['PRP'] }, { n: 4, waves: ['AASS', 'HH'], camp: true }, { n: 5, waves: ['PPPA'] }, { n: 6, waves: ['RRSS', 'HPPA', 'HHR'] }],
    secret: 7, exit: 6
  },
  { // ৪. শিয়াল মন্দির: মাঝের চত্বর থেকে তিন দিকে লণ্ঠন, উপরে মন্দির
    theme: 'maple', sky: [0x2a1a3a, 0xf08a4a], fog: [0x6a3a3a, 0.018], sun: [0xff9a55, 2.4, -50, 22, -5], hemi: [0xd08a70, 0x2a1818, 0.9], weather: 'leaves', ground: 'stone', floor: 'dirt',
    nodes: [[0, 0, 8, 0], [0, 32, 15, 3], [-38, 38, 10, 4], [38, 30, 10, 2], [6, 68, 10, 6], [0, 108, 17, 10], [-28, 74, 7, 7]],
    edges: [[0, 1, 3], [1, 2, 2.6], [1, 3, 2.6], [1, 4, 2.6], [4, 5, 3.4], [4, 6, 1.8]],
    zones: [{ n: 1, waves: ['RRY', 'SSA'] }, { n: 2, waves: ['YYR', 'BR'] }, { n: 3, waves: ['SSS', 'YYA'] }, { n: 4, waves: ['PPY', 'BB'] }, { n: 5, boss: 'fox' }],
    lanterns: [2, 3, 4], secret: 6, exit: 5
  },
  { // ৫. যুদ্ধক্ষেত্র: বিশাল খোলা মাঠ, সহ্যশক্তি
    theme: 'battle', sky: [0x6c7278, 0xa7a49c], fog: [0x8b8d8a, 0.026], sun: [0xe8e4d8, 1.3, 10, 60, 10], hemi: [0xc0c6cc, 0x3a342a, 1.0], weather: 'ash', ground: 'dirt', floor: 'dirt',
    nodes: [[0, 0, 10, 0], [0, 48, 32, 0], [-44, 62, 9, 0], [0, 100, 10, 0]],
    edges: [[0, 1, 6], [1, 2, 3], [1, 3, 6]],
    zones: [{ n: 1, waves: ['YYY', 'YYRR', 'YYAA', 'BBY', 'HYYY', 'SSSSY', 'PPPYA', 'HHBB', 'YYYYYY'] }, { n: 3, waves: ['BBYY', 'HHYA'] }],
    secret: 2, exit: 3
  },
  { // ৬. খাড়া পাহাড়: জিগজ্যাগ সিঁড়ি, অনেক উঁচু
    theme: 'cliff', sky: [0x02040a, 0x1a2440], fog: [0x0e1426, 0.014], sun: [0x9ab4ff, 1.5, 25, 50, -30], hemi: [0x3a4a78, 0x15121a, 1.0], weather: 'storm', ground: 'stone', floor: 'abyss', lightning: true,
    nodes: [[0, 0, 9, 0], [30, 20, 9, 7], [-4, 40, 10, 14], [28, 62, 9, 21], [-2, 82, 11, 28], [10, 118, 18, 36], [-32, 46, 7, 15]],
    edges: [[0, 1, 2.6], [1, 2, 2.6], [2, 3, 2.6], [3, 4, 2.6], [4, 5, 3], [2, 6, 1.6]],
    zones: [{ n: 1, waves: ['RRA', 'SS'] }, { n: 2, waves: ['PPA', 'HRR'] }, { n: 3, waves: ['SSSA'] }, { n: 4, waves: ['HPP', 'YYYY'] }, { n: 5, boss: 'monk' }],
    secret: 6, exit: 5
  },
  { // ৭. তুষার গিরিপথ: লুকিয়ে চলা
    theme: 'snow', sky: [0x9bb2cc, 0xe8eef2], fog: [0xc2cfdc, 0.022], sun: [0xfff2dc, 1.7, 45, 28, -20], hemi: [0xdce8ff, 0x6a707a, 0.9], weather: 'snow', ground: 'snow', floor: 'snow', stealth: true,
    nodes: [[0, 0, 8, 0], [22, 24, 13, 2], [-10, 50, 14, 4], [-40, 72, 11, 5], [6, 86, 13, 6], [34, 112, 12, 8], [8, 142, 14, 9], [-36, 34, 8, 5]],
    edges: [[0, 1, 3], [1, 2, 3], [2, 3, 2.6], [2, 4, 3], [4, 5, 3], [5, 6, 3.4], [2, 7, 1.8]],
    zones: [{ n: 1, waves: ['RAR'], idle: true }, { n: 2, waves: ['SPAR'], idle: true }, { n: 3, waves: ['AASH'], idle: true }, { n: 4, waves: ['PPBA'], idle: true }, { n: 5, waves: ['HSSA'], idle: true }, { n: 6, waves: ['BBPP', 'HHAA'] }],
    rescue: [[3, 'scout'], [5, 'scout'], [2, 'scout']], secret: 7, exit: 6
  },
  { // ৮. জলপ্রপাত ও কারাগার: পেঁচানো আরোহণ
    theme: 'falls', sky: [0x20244a, 0xff9d5c], fog: [0x7a5a62, 0.013], sun: [0xffa860, 2.3, -35, 20, 45], hemi: [0xb890a8, 0x202428, 1.0], weather: 'spray', ground: 'stone', floor: 'water',
    nodes: [[0, 0, 9, 1], [34, 14, 10, 6], [44, 50, 10, 11], [20, 78, 11, 16], [-16, 72, 10, 21], [-22, 40, 10, 26], [8, 36, 17, 33], [62, 66, 7, 12]],
    edges: [[0, 1, 2.8], [1, 2, 2.8], [2, 3, 2.8], [3, 4, 2.8], [4, 5, 2.8], [5, 6, 2.8], [2, 7, 1.7]],
    zones: [{ n: 1, waves: ['BRR', 'AAS'] }, { n: 2, waves: ['YYPP'] }, { n: 3, waves: ['BBB', 'HSS'] }, { n: 4, waves: ['YYYA', 'HPP'] }, { n: 5, waves: ['SSSS', 'BBH'] }, { n: 6, boss: 'monkey' }],
    secret: 7, exit: 6
  },
  { // ৯. দুর্গনগরী: গ্রিড রাস্তা ও তিন ফটক
    theme: 'castle', sky: [0x06060a, 0x3a1c14], fog: [0x171114, 0.021], sun: [0x8c9cd0, 1.0, 30, 45, -30], hemi: [0x504a6a, 0x2a140c, 1.0], weather: 'rain', ground: 'cobble', floor: 'dirt', lightning: true,
    nodes: [[0, 0, 10, 0], [-24, 26, 10, 0], [24, 26, 10, 0], [0, 50, 12, 0], [0, 80, 14, 1], [-28, 104, 11, 2], [28, 104, 11, 2], [0, 132, 15, 3], [0, 168, 14, 4], [-52, 104, 7, 2]],
    edges: [[0, 1, 3.4], [0, 2, 3.4], [1, 3, 3.4], [2, 3, 3.4], [3, 4, 4], [4, 5, 3.4], [4, 6, 3.4], [5, 7, 3.4], [6, 7, 3.4], [7, 8, 4.2], [5, 9, 1.8]],
    zones: [{ n: 1, waves: ['RRPA'] }, { n: 2, waves: ['SSSA'] }, { n: 3, waves: ['HPP', 'RRRA'] }, { n: 4, waves: ['HHAA', 'YYBB'] }, { n: 5, waves: ['PPPH'] }, { n: 6, waves: ['SSSSA'] }, { n: 7, waves: ['HHPP', 'BBYY', 'HSSAA'] }, { n: 8, waves: ['HHH', 'PPSSAA'] }],
    gates: [[3, 4], [7, 8], [5, 7]], secret: 9, exit: 8
  },
  { // ১০. অন্তহীন রাতের সিংহাসন
    theme: 'throne', sky: [0x0a0004, 0x4a0712], fog: [0x22040a, 0.014], sun: [0xff3a4a, 1.6, 0, 40, 80], hemi: [0x7a2a3a, 0x140408, 1.1], weather: 'embers', ground: 'stone', floor: 'abyss',
    nodes: [[0, 0, 9, 0], [0, 32, 12, 2], [0, 64, 12, 4], [0, 96, 13, 6], [0, 142, 22, 9], [-28, 64, 7, 4]],
    edges: [[0, 1, 3], [1, 2, 3], [2, 3, 3], [3, 4, 4.5], [2, 5, 1.6]],
    zones: [{ n: 1, waves: ['YYSS', 'HYY'] }, { n: 2, waves: ['BBPA', 'SSSS'] }, { n: 3, waves: ['HHAA', 'YYYYY', 'HBB'] }, { n: 4, boss: 'kurayami' }],
    secret: 5, exit: 4, aya: true
  }
];
