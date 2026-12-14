function bindCardTransliteration(form) {
  const transliterationPairs = [
    [form.elements.fullName, form.elements.fullNameHindi],
    [form.elements.relativeName, form.elements.relativeNameHindi],
    [form.elements.address, form.elements.addressHindi],
    [form.elements.constituency, form.elements.constituencyHindi],
    [form.elements.registrationOfficer, form.elements.registrationOfficerHindi],
  ];
  const manuallyEditedHindi = new WeakSet();

  const hindiWords = {
    a: "ए",
    address: "पता",
    agra: "आगरा",
    electoral: "निर्वाचक",
    father: "पिता",
    full: "पूरा",
    husband: "पति",
    id: "आईडी",
    jajau: "जाजऊ",
    kheragarh: "खैरागढ़",
    name: "नाम",
    number: "संख्या",
    officer: "अधिकारी",
    pradesh: "प्रदेश",
    registration: "रजिस्ट्रीकरण",
    todupura: "टोडूपुरा",
    uttar: "उत्तर",
    voter: "मतदाता",
    rajveer: "राजवीर",
    rajvir: "राजवीर",
    raj: "राज",
    veer: "वीर",
    vir: "वीर",
    krishna: "कृष्ण",
    krishan: "कृष्ण",
    dharm: "धर्म",
    beedha: "बीधा",
    ram: "राम",
    singh: "सिंह",
    kumar: "कुमार",
    sharma: "शर्मा",
    verma: "वर्मा",
    devi: "देवी",
    mohan: "मोहन",
    rohan: "रोहन",
    rahul: "राहुल",
    amit: "अमित",
    ankit: "अंकित",
    ajay: "अजय",
    akash: "आकाश",
    akshay: "अक्षय",
    anil: "अनिल",
    anjali: "अंजलि",
    arvind: "अरविंद",
    deepak: "दीपक",
    dinesh: "दिनेश",
    geeta: "गीता",
    kiran: "किरण",
    manoj: "मनोज",
    meena: "मीना",
    nisha: "निशा",
    neha: "नेहा",
    pooja: "पूजा",
    priya: "प्रिया",
    ravi: "रवि",
    ramesh: "रमेश",
    rajesh: "राजेश",
    sanjay: "संजय",
    seema: "सीमा",
    sita: "सीता",
    sunil: "सुनील",
    suresh: "सुरेश",
    vikas: "विकास",
    vijay: "विजय",
    constituency: "निर्वाचन",
    area: "क्षेत्र",
  };

  const consonants = [
    ["ksh", "क्ष"], ["chh", "छ"], ["kh", "ख"], ["gh", "घ"], ["ch", "च"],
    ["jh", "झ"], ["th", "थ"], ["dh", "ध"], ["ph", "फ"], ["bh", "भ"],
    ["sh", "श"], ["ng", "ङ"], ["ny", "ञ"], ["gy", "ज्ञ"], ["tr", "त्र"],
    ["k", "क"], ["g", "ग"], ["j", "ज"], ["t", "त"], ["d", "द"],
    ["n", "न"], ["p", "प"], ["b", "ब"], ["m", "म"], ["y", "य"],
    ["r", "र"], ["l", "ल"], ["v", "व"], ["w", "व"], ["s", "स"],
    ["h", "ह"], ["f", "फ़"], ["z", "ज़"], ["q", "क़"], ["c", "क"],
  ];

  const vowels = [
    ["aa", "ा", "आ"], ["ee", "ी", "ई"], ["ii", "ी", "ई"],
    ["oo", "ू", "ऊ"], ["uu", "ू", "ऊ"], ["ai", "ै", "ऐ"],
    ["au", "ौ", "औ"], ["a", "", "अ"], ["i", "ि", "इ"],
    ["u", "ु", "उ"], ["e", "े", "ए"], ["o", "ो", "ओ"],
  ];

  function transliterateWord(word) {
    const knownWord = hindiWords[word];
    if (knownWord) return knownWord;

    let output = "";
    let index = 0;
    let hasPendingConsonant = false;

    while (index < word.length) {
      const consonant = consonants.find(([latin]) => word.startsWith(latin, index));
      if (consonant) {
        if (hasPendingConsonant) output += "्";
        output += consonant[1];
        hasPendingConsonant = true;
        index += consonant[0].length;
        continue;
      }

      const vowel = vowels.find(([latin]) => word.startsWith(latin, index));
      if (vowel) {
        output += hasPendingConsonant ? vowel[1] : vowel[2];
        hasPendingConsonant = false;
        index += vowel[0].length;
        continue;
      }

      output += word[index];
      hasPendingConsonant = false;
      index += 1;
    }

    return output;
  }

  function transliterateToHindi(value) {
    return value.replace(/[A-Za-z]+/g, (word) =>
      transliterateWord(word.toLowerCase()),
    );
  }

  for (const [englishInput, hindiInput] of transliterationPairs) {
    englishInput.addEventListener("input", () => {
      if (!manuallyEditedHindi.has(hindiInput)) {
        hindiInput.value = transliterateToHindi(englishInput.value);
      }
    });

    hindiInput.addEventListener("input", () => {
      manuallyEditedHindi.add(hindiInput);
    });
  }
  return manuallyEditedHindi;
}
