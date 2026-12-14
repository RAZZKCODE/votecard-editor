(() => {
  const editor = document.querySelector('#card-json-input');
  const error = document.querySelector('#card-json-error');
  const form = document.querySelector('#details-form');
  const inputs = form.elements;
  const manuallyEditedHindi = bindCardTransliteration(form);
  const artwork = document.querySelector('#card-artwork');
  const canvas = artwork.querySelector('.o2Yl2g');
  let currentDetails;
  const cardActions = bindCardActions({
    form, artwork, editor,
    getDetails: () => currentDetails,
    getQrFields: (details) => {
      const [english, hindi] = languages(details[keys.name]);
      return { id: text(details[keys.voterId]), name: english || hindi || '' };
    },
  });

  function fitArtwork() {
    const scale = artwork.clientWidth / 2166.62;
    canvas.style.transform = `scale(${scale}) translateY(-240px)`;
  }

  fitArtwork();
  new ResizeObserver(fitArtwork).observe(artwork);
  const fields = document.querySelectorAll('[data-card-field]');
  const keys = {
    voterId: 'Voter ID number / मतदाता पहचान संख्या',
    name: 'Full name / पूरा नाम',
    father: "Father's name / पिता का नाम",
    husband: "Husband's name / पति का नाम",
    relationship: 'Relationship / संबंध',
    gender: 'Gender / लिंग',
    birthDate: 'Date of birth / जन्म तिथि',
    address: 'Address / पता',
    constituency: 'Constituency / निर्वाचन क्षेत्र',
    officer: 'Electoral Registration Officer / निर्वाचक रजिस्ट्री अधिकारी',
    downloadDate: 'Download date / डाउनलोड की तारीख',
    issueDate: 'Download or issue date / डाउनलोड या जारी करने की तारीख',
    helpline: 'Voter helpline / मतदाता हेल्पलाइन',
  };

  function text(value) {
    return typeof value === 'string' || typeof value === 'number'
      ? String(value).trim()
      : '';
  }

  function languages(value) {
    if (value && typeof value === 'object') {
      return [text(value.English), text(value['हिन्दी'] ?? value['हिंदी'])];
    }
    return text(value).split(/\s*\/\s*/, 2);
  }

  function displayDate(value) {
    return text(value).replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3-$2-$1');
  }

  function label(prefix, value) {
    return value ? `${prefix} ${value}` : prefix;
  }

  function isHusband(details) {
    return /^husband\b/i.test(text(details[keys.relationship])) || (
      !details[keys.relationship] && Object.hasOwn(details, keys.husband)
    );
  }

  function render(details) {
    const [nameEnglish, nameHindi = ''] = languages(details[keys.name]);
    const husband = isHusband(details);
    const [relativeEnglish, relativeHindi = ''] = languages(details[husband ? keys.husband : keys.father]);
    const [genderEnglish, genderHindi] = languages(details[keys.gender]);
    const [addressEnglish, addressHindi = ''] = languages(details[keys.address]);
    const [constituencyEnglish, constituencyHindi] = languages(details[keys.constituency]);
    const [officerEnglish, officerHindi] = languages(details[keys.officer]);
    const englishOfficer = label(
      'Electoral Registration Officer,',
      [officerEnglish, constituencyEnglish].filter(Boolean).join(', '),
    );
    const hindiOfficer = label(
      'निर्वाचक रजिस्ट्रीकरण अधिकारी,',
      [officerHindi, constituencyHindi].filter(Boolean).join(', '),
    );
    const issueDate = label('Download Date -:', displayDate(details[keys.issueDate] || details[keys.downloadDate]));
    const voterId = text(details[keys.voterId]);
    const values = {
      voterId,
      nameEnglish: label('Name:', nameEnglish),
      nameHindi: label('नाम:', nameHindi),
      relativeEnglish: label(husband ? "Husband's Name:" : "Father's Name:", relativeEnglish),
      relativeHindi: label(husband ? 'पति का नाम:' : 'पिता का नाम:', relativeHindi),
      gender: label('लिंग / Gender:', [genderHindi, genderEnglish].filter(Boolean).join(' / ')),
      birthDate: label('Date of Birth / Age:', displayDate(details[keys.birthDate])),
      addressEnglish: label('Address:', addressEnglish),
      addressHindi: label('पता:', addressHindi),
      officerEnglish: englishOfficer,
      officerHindi: hindiOfficer,
      issueDate,
      officerDetails: `${hindiOfficer} ${englishOfficer} ${issueDate}`,
      helpline: text(details[keys.helpline]),
    };

    for (const field of fields) {
      field.textContent = values[field.dataset.cardField];
    }
    cardActions.updateQr(details);
    document.title = voterId ? `e-EPIC ${voterId}` : 'e-EPIC';
  }

  const bilingualFields = {
    fullName: keys.name,
    address: keys.address,
    constituency: keys.constituency,
    registrationOfficer: keys.officer,
  };
  const genderLabels = {
    Female: 'Female / महिला',
    Male: 'Male / पुरुष',
    Other: 'Other / अन्य',
    'Prefer not to say': 'Prefer not to say / बताना नहीं चाहते',
  };

  function updateRelationshipLabels() {
    const husband = inputs.relationship.value === 'husband';
    const hindi = husband ? 'पति का नाम' : 'पिता का नाम';
    const english = husband ? "Husband's name" : "Father's name";
    document.querySelector('#relative-name-label').textContent = `${hindi} / ${english}`;
    document.querySelector('#relative-name-hindi-label').textContent = `${hindi} (हिंदी) / ${english} (Hindi)`;
  }

  function fillLanguages(name, value) {
    const [english, hindi = ''] = languages(value);
    inputs[name].value = english;
    const hindiInput = inputs[`${name}Hindi`];
    hindiInput.value = hindi;
    manuallyEditedHindi.delete(hindiInput);
  }

  function inputDate(value) {
    return text(value).replace(/^(\d{2})-(\d{2})-(\d{4})$/, '$3-$2-$1');
  }

  function fillForm(details) {
    const husband = isHusband(details);
    inputs.voterId.value = text(details[keys.voterId]);
    const hasBlankRelationship = Object.hasOwn(details, keys.relationship) && !text(details[keys.relationship]);
    inputs.relationship.value = hasBlankRelationship ? '' : husband ? 'husband' : 'father';
    updateRelationshipLabels();
    fillLanguages('relativeName', details[husband ? keys.husband : keys.father]);
    for (const [name, key] of Object.entries(bilingualFields)) {
      fillLanguages(name, details[key]);
    }
    inputs.gender.value = languages(details[keys.gender])[0];
    inputs.dateOfBirth.value = inputDate(details[keys.birthDate]);
    inputs.issueDate.value = inputDate(details[keys.issueDate] || details[keys.downloadDate]);
    inputs.helpline.value = text(details[keys.helpline]);
  }

  function readLanguages(name) {
    return { English: inputs[name].value, हिन्दी: inputs[`${name}Hindi`].value };
  }

  function updateFromForm(event) {
    const name = event.target.name;
    const baseName = name.replace(/Hindi$/, '');
    const details = { ...currentDetails };
    const directKeys = { voterId: keys.voterId, helpline: keys.helpline, dateOfBirth: keys.birthDate };

    if (Object.hasOwn(bilingualFields, baseName)) {
      details[bilingualFields[baseName]] = readLanguages(baseName);
    } else if (name === 'relationship' || baseName === 'relativeName') {
      const husband = inputs.relationship.value === 'husband';
      details[keys.relationship] = inputs.relationship.value === '' ? '' : husband ? 'Husband / पति' : 'Father / पिता';
      details[husband ? keys.husband : keys.father] = readLanguages('relativeName');
      delete details[husband ? keys.father : keys.husband];
      updateRelationshipLabels();
    } else if (name === 'gender') {
      details[keys.gender] = genderLabels[inputs.gender.value] ?? '';
    } else if (name === 'issueDate') {
      delete details[keys.downloadDate];
      details[keys.issueDate] = inputs.issueDate.value;
    } else if (Object.hasOwn(directKeys, name)) {
      details[directKeys[name]] = event.target.value;
    } else {
      return;
    }

    editor.value = JSON.stringify(details, null, 2);
    showDetails(details);
  }

  function showDetails(details) {
    currentDetails = details;
    editor.removeAttribute('aria-invalid');
    error.hidden = true;
    render(details);
  }

  function updateCard() {
    let details;
    try {
      details = JSON.parse(editor.value);
      if (!details || typeof details !== 'object' || Array.isArray(details)) {
        throw new TypeError('Expected a JSON object');
      }
    } catch {
      editor.setAttribute('aria-invalid', 'true');
      error.textContent = 'JSON ठीक करें। / Enter a valid JSON object.';
      error.hidden = false;
      return;
    }

    fillForm(details);
    showDetails(details);
  }

  form.addEventListener('input', updateFromForm);
  editor.addEventListener('input', updateCard);
  const saved = cardActions.readSavedDetails();
  if (saved) editor.value = JSON.stringify(saved, null, 2);
  updateCard();
})();

