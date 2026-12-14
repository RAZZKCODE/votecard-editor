function bindCardActions({ form, artwork, editor, getDetails, getQrFields }) {
  const storageKey = 'votecard.saved.v1';
  const qrKeyStorage = 'votecard.qr-key.v1';
  const photoInput = document.querySelector('#card-photo-input');
  const photoReset = document.querySelector('#card-photo-reset');
  const photoStatus = document.querySelector('#card-photo-status');
  const cropPanel = document.querySelector('#card-photo-crop');
  const cropCanvas = document.querySelector('#card-crop-preview');
  const cropContext = cropCanvas.getContext('2d', { alpha: false });
  const cropZoom = document.querySelector('#card-crop-zoom');
  const cropZoomValue = document.querySelector('#card-crop-zoom-value');
  const cropX = document.querySelector('#card-crop-x');
  const cropY = document.querySelector('#card-crop-y');
  const cropReset = document.querySelector('#card-crop-reset');
  const jpegDataUrl = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
  const photoNodes = [...artwork.querySelectorAll('[data-card-photo]')];
  const originalPhotos = photoNodes.map((node) => node.src);
  const qrStatus = document.querySelector('#card-qr-status');
  const password = document.querySelector('#card-qr-password');
  const qrImage = document.querySelector('#card-qr-image');
  const qrText = document.querySelector('#card-qr-token');
  const readButton = document.querySelector('#card-qr-read');
  const qrOutput = document.querySelector('#card-qr-output');
  const saveButton = document.querySelector('#card-save');
  const saveStatus = document.querySelector('#card-save-status');
  const exportStatus = document.querySelector('#card-export-status');
  const downloadButtons = document.querySelectorAll('[data-export]');
  const encoder = new TextEncoder();
  const tokenPattern = /^(VC[12])\.([A-Za-z0-9_-]{38,310})$/;
  let savedQr = null;
  let renderedToken = '';
  let requestedIdentity = '';
  let automaticKey;
  let pendingQr;
  let qrTimer;
  let photo = '';
  let photoRevision = 0;
  let pendingPhoto;
  let cropSource;
  let cropFrame;
  let cropDrag;

  function showStatus(element, message) {
    element.textContent = message;
    element.hidden = !message;
  }

  async function deriveKey(passphrase, salt, usage) {
    const material = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      [usage],
    );
  }

  function encodeBytes(bytes) {
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeBytes(value) {
    return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), (character) => character.charCodeAt(0));
  }

  function browserQrKey() {
    if (!automaticKey) {
      let bytes = crypto.getRandomValues(new Uint8Array(32));
      try {
        const savedKey = localStorage.getItem(qrKeyStorage);
        if (savedKey) bytes = decodeBytes(savedKey);
        else localStorage.setItem(qrKeyStorage, encodeBytes(bytes));
      } catch {
        // The automatic QR can still be generated in this tab if storage is unavailable.
      }
      automaticKey = crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
    }
    return automaticKey;
  }

  async function encryptQrFields(fields, passphrase) {
    if (passphrase && passphrase.length < 12) throw new Error('QR password needs at least 12 characters.');
    const salt = passphrase ? crypto.getRandomValues(new Uint8Array(16)) : new Uint8Array();
    const key = passphrase ? await deriveKey(passphrase, salt, 'encrypt') : await browserQrKey();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(fields)));
    const packed = new Uint8Array(salt.length + iv.length + ciphertext.length);
    packed.set(salt);
    packed.set(iv, salt.length);
    packed.set(ciphertext, salt.length + iv.length);
    return `${passphrase ? 'VC1' : 'VC2'}.${encodeBytes(packed)}`;
  }

  async function decryptQrFields(token, passphrase) {
    const match = tokenPattern.exec(token.trim());
    if (!match) throw new Error('Paste a valid QR text.');
    const packed = decodeBytes(match[2]);
    const offset = match[1] === 'VC1' ? 16 : 0;
    const key = offset ? await deriveKey(passphrase, packed.subarray(0, offset), 'decrypt') : await browserQrKey();
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: packed.subarray(offset, offset + 12) },
      key,
      packed.subarray(offset + 12),
    );
    return JSON.parse(new TextDecoder().decode(plaintext));
  }

  function shortQrText(value, maxCharacters, maxBytes) {
    const characters = Array.from(value).slice(0, maxCharacters);
    while (encoder.encode(JSON.stringify(characters.join(''))).length > maxBytes) characters.pop();
    return characters.join('');
  }
  function qrIdentity(details) {
    const { id, name } = getQrFields(details);
    const shortId = shortQrText(id, 20, 40);
    const shortName = shortQrText(name, 32, 80);
    return shortId || shortName ? JSON.stringify({ id: shortId, name: shortName }) : '';
  }

  function qrImageUrl(token) {
    const qr = qrcode(0, 'M');
    qr.addData(token, 'Byte');
    qr.make();
    return qr.createDataURL(8, 32);
  }

  function showQr(token) {
    if (token === renderedToken) return;
    if (token) qrImage.src = qrImageUrl(token);
    else qrImage.removeAttribute('src');
    qrImage.hidden = !token;
    renderedToken = token;
  }

  async function getQr(identity) {
    if (!identity) return '';
    if (savedQr?.identity === identity) return savedQr.token;
    if (pendingQr?.identity !== identity) {
      pendingQr = { identity, token: encryptQrFields(identity) };
    }
    return pendingQr.token;
  }

  async function renderQr(identity) {
    const generatedToken = await getQr(identity);
    if (identity !== requestedIdentity) return;
    showQr(savedQr?.identity === identity ? savedQr.token : generatedToken);
    showStatus(qrStatus, '');
  }

  function updateQr(details) {
    const identity = qrIdentity(details);
    if (identity === requestedIdentity) return;
    requestedIdentity = identity;
    clearTimeout(qrTimer);
    if (savedQr?.identity === identity) {
      showQr(savedQr.token);
      return;
    }
    showQr('');
    showStatus(qrStatus, '');
    if (identity) {
      qrTimer = setTimeout(() => renderQr(identity).catch(() => {
        if (identity === requestedIdentity) showStatus(qrStatus, 'QR could not be generated in this browser.');
      }), 120);
    }
  }

  function setPhoto(value) {
    photo = value;
    for (const [index, node] of photoNodes.entries()) {
      node.src = value || originalPhotos[index];
      node.classList.toggle('custom-photo', Boolean(value));
    }
    photoReset.hidden = !value;
  }

  async function normalizePhoto(file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 15 * 1024 * 1024) {
      throw new Error('Choose a JPG, PNG, or WebP photo under 15 MB.');
    }
    const image = await createImageBitmap(file);
    try {
      const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
      const output = document.createElement('canvas');
      output.width = Math.max(1, Math.round(image.width * scale));
      output.height = Math.max(1, Math.round(image.height * scale));
      const context = output.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, output.width, output.height);
      context.drawImage(image, 0, 0, output.width, output.height);
      return output.toDataURL('image/jpeg', 0.93);
    } finally {
      image.close();
    }
  }

  function readCrop() {
    return { zoom: cropZoom.valueAsNumber, x: cropX.valueAsNumber, y: cropY.valueAsNumber };
  }

  function setCrop({ zoom = 1, x = 0, y = 0 } = {}) {
    cropZoom.value = zoom;
    cropX.value = x;
    cropY.value = y;
  }

  function cropSize(zoom) {
    const { naturalWidth, naturalHeight } = cropSource.image;
    const scale = zoom * Math.max(cropCanvas.width / naturalWidth, cropCanvas.height / naturalHeight);
    return { width: naturalWidth * scale, height: naturalHeight * scale };
  }

  function drawCrop(updateCard = true) {
    if (!cropSource) return;
    const { zoom, x, y } = readCrop();
    const { width, height } = cropSize(zoom);
    const left = (cropCanvas.width - width) * (1 - x / 100) / 2;
    const top = (cropCanvas.height - height) * (1 - y / 100) / 2;
    cropContext.drawImage(cropSource.image, left, top, width, height);
    cropZoomValue.value = `${Math.round(zoom * 100)}%`;
    if (updateCard) setPhoto(cropCanvas.toDataURL('image/jpeg', 0.91));
  }

  function scheduleCrop() {
    if (cropFrame !== undefined) return;
    cropFrame = requestAnimationFrame(() => {
      cropFrame = undefined;
      drawCrop();
    });
  }

  function flushCrop() {
    if (cropFrame === undefined) return;
    cancelAnimationFrame(cropFrame);
    cropFrame = undefined;
    drawCrop();
  }

  async function openCrop(source, revision, settings) {
    const image = new Image();
    image.src = source;
    await image.decode();
    if (revision !== photoRevision) return;
    flushCrop();
    cropSource = { source, image };
    cropDrag = undefined;
    setCrop(settings);
    cropPanel.hidden = false;
    drawCrop(settings === undefined);
  }

  function pickPhoto() {
    const [file] = photoInput.files;
    if (!file) return;
    const revision = ++photoRevision;
    showStatus(photoStatus, 'Loading photo…');
    pendingPhoto = normalizePhoto(file).then((value) => openCrop(value, revision)).then(() => {
      if (revision === photoRevision) showStatus(photoStatus, 'Adjust the crop, then select Save to keep it.');
    }).catch((error) => {
      if (revision === photoRevision) showStatus(photoStatus, error.message || 'The photo could not be opened.');
    });
  }

  function startCropDrag(event) {
    if (event.button !== 0 || !cropSource) return;
    const { zoom, x, y } = readCrop();
    const rect = cropCanvas.getBoundingClientRect();
    const { width, height } = cropSize(zoom);
    cropDrag = {
      id: event.pointerId, x, y, startX: event.clientX, startY: event.clientY,
      xScale: width - cropCanvas.width > 0.01 ? 200 * cropCanvas.width / rect.width / (width - cropCanvas.width) : 0,
      yScale: height - cropCanvas.height > 0.01 ? 200 * cropCanvas.height / rect.height / (height - cropCanvas.height) : 0,
    };
    cropCanvas.setPointerCapture(event.pointerId);
  }

  function moveCrop(event) {
    if (cropDrag?.id !== event.pointerId) return;
    cropX.valueAsNumber = cropDrag.x + (event.clientX - cropDrag.startX) * cropDrag.xScale;
    cropY.valueAsNumber = cropDrag.y + (event.clientY - cropDrag.startY) * cropDrag.yScale;
    scheduleCrop();
  }

  function readSavedDetails() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (!saved?.details || typeof saved.details !== 'object' || Array.isArray(saved.details)) return null;
      if (typeof saved.qr === 'string' && tokenPattern.test(saved.qr)) {
        savedQr = { identity: qrIdentity(saved.details), token: saved.qr };
      }
      if (typeof saved.photo === 'string' && jpegDataUrl.test(saved.photo)) {
        setPhoto(saved.photo);
        const savedCrop = saved.photoCrop;
        if (savedCrop && typeof savedCrop.source === 'string' && jpegDataUrl.test(savedCrop.source)) {
          pendingPhoto = openCrop(savedCrop.source, photoRevision, savedCrop.settings ?? {}).catch(() => {
            if (!cropSource) cropPanel.hidden = true;
          });
        }
      }
      return saved.details;
    } catch {
      showStatus(saveStatus, 'Saved card could not be read from this browser.');
      return null;
    }
  }

  async function save(event) {
    event.preventDefault();
    if (saveButton.disabled) return;
    if (editor.hasAttribute('aria-invalid')) {
      showStatus(saveStatus, 'Fix the JSON before saving.');
      return;
    }

    const details = getDetails();
    const identity = qrIdentity(details);
    const passphrase = password.value;
    saveButton.disabled = true;
    showStatus(saveStatus, 'Saving…');
    try {
      if (passphrase && !identity) {
        showStatus(saveStatus, 'Enter a name or voter ID to generate a QR.');
        return;
      }
      await pendingPhoto;
      flushCrop();
      const photoSnapshot = photo;
      const photoCrop = cropSource ? { source: cropSource.source, settings: readCrop() } : null;
      const token = passphrase ? await encryptQrFields(identity, passphrase) : await getQr(identity);
      localStorage.setItem(storageKey, JSON.stringify({ details, qr: token, photo: photoSnapshot, photoCrop }));
      savedQr = { identity, token };
      if (identity === requestedIdentity) showQr(token);
      if (password.value === passphrase) password.value = '';
      showStatus(saveStatus, 'Saved in this browser.');
    } catch (error) {
      showStatus(saveStatus, error.name === 'QuotaExceededError' || error.name === 'SecurityError'
        ? 'This browser could not save the card locally.'
        : error instanceof Error ? error.message : 'The card could not be saved.');
    } finally {
      saveButton.disabled = false;
    }
  }

  async function readQr() {
    readButton.disabled = true;
    showStatus(qrOutput, 'Reading QR…');
    try {
      const result = await decryptQrFields(qrText.value, password.value);
      showStatus(qrOutput, [result.name, result.id].filter(Boolean).join('\n'));
    } catch {
      showStatus(qrOutput, 'Could not decrypt. Open the QR in the browser that created it or enter its password.');
    } finally {
      readButton.disabled = false;
    }
  }

  function downloadBlob(blob, filename) {
    if (!blob) throw new Error('Download is empty.');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  async function download(format) {
    for (const button of downloadButtons) button.disabled = true;
    showStatus(exportStatus, 'Preparing download…');
    try {
      await pendingPhoto;
      await renderQr(requestedIdentity);
      flushCrop();
      await Promise.all([...artwork.querySelectorAll('img[src]')].map((img) => img.decode()));
      await document.fonts.ready;
      const capture = await html2canvas(artwork, {
        backgroundColor: '#ffffff',
        logging: false,
        foreignObjectRendering: true,
        scale: 1,
        width: 2167,
        height: 850,
        onclone: (clonedDocument, clonedArtwork) => {
          clonedDocument.body.append(clonedArtwork);
          Object.assign(clonedArtwork.style, { position: 'absolute', left: '0', top: '0', margin: '0' });
          clonedArtwork.style.width = '2167px';
          clonedArtwork.style.height = '850px';
          clonedArtwork.querySelector('.o2Yl2g').style.transform = 'translateY(-240px)';
          return clonedDocument.fonts.ready;
        },
      });
      if (format === 'pdf') {
        const width = 280;
        const height = width * capture.height / capture.width;
        const pdf = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: [width, height] });
        pdf.addImage(capture, 'PNG', 0, 0, width, height);
        downloadBlob(pdf.output('blob'), 'voter-card.pdf');
      } else {
        const png = await new Promise((resolve) => capture.toBlob(resolve, 'image/png'));
        downloadBlob(png, 'voter-card.png');
      }
      showStatus(exportStatus, 'Download ready.');
    } catch (error) {
      console.error(error);
      showStatus(exportStatus, 'The card could not be downloaded.');
    } finally {
      for (const button of downloadButtons) button.disabled = false;
    }
  }

  photoInput.addEventListener('change', pickPhoto);
  for (const control of [cropZoom, cropX, cropY]) control.addEventListener('input', scheduleCrop);
  cropReset.addEventListener('click', () => {
    setCrop();
    scheduleCrop();
  });
  cropCanvas.addEventListener('pointerdown', startCropDrag);
  cropCanvas.addEventListener('pointermove', moveCrop);
  cropCanvas.addEventListener('lostpointercapture', () => { cropDrag = undefined; });
  photoReset.addEventListener('click', () => {
    photoRevision += 1;
    photoInput.value = '';
    cropSource = undefined;
    cropDrag = undefined;
    cropPanel.hidden = true;
    setPhoto('');
    showStatus(photoStatus, 'Original photo restored. Select Save to keep it.');
  });
  form.addEventListener('submit', save);
  form.addEventListener('input', () => showStatus(saveStatus, ''));
  editor.addEventListener('input', () => showStatus(saveStatus, ''));
  readButton.addEventListener('click', readQr);
  for (const button of downloadButtons) {
    button.addEventListener('click', () => download(button.dataset.export));
  }
  return { readSavedDetails, updateQr };
}



