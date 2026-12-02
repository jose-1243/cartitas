/* Panel privado de cartas secretas · sin build step, Supabase JS CDN. */
(() => {
  "use strict";

  const config = window.CACHETONCITA_CONFIG || {};
  const $ = (selector) => document.querySelector(selector);
  const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
  const MAX_AUDIO_BYTES = 24 * 1024 * 1024;
  const AR_TZ = "America/Argentina/Buenos_Aires";

  let supabase = null;
  let letters = [];
  let readCounts = new Map();
  let devices = [];
  let photoRequests = [];
  let photoRefreshTimer = null;
  let photoPollTimer = null;
  let editingId = null;
  let currentLetter = null;
  let signedUrlCache = new Map();
  let previewObjectUrls = [];
  let removeExistingImage = false;
  let removeExistingAudio = false;
  let calendarDays = new Map();
  let calendarEditingDay = null;
  let radioTracks = [];
  let radioSession = null;
  let radioProfiles = new Map();
  let radioEditingId = null;
  let radioVerifiedVideoId = "";
  let radioRealtime = null;
  let radioRefreshTimer = null;
  let toastTimer = null;

  const els = {};

  document.addEventListener("DOMContentLoaded", init);

  async function init() {
    supabase = window.supabase.createClient(config.supabaseUrl, config.supabaseKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });

    cacheElements();
    bindEvents();
    updateContentCount();
    updateScheduleVisibility();
    updatePreview();

    await loadAll();
  }

  function cacheElements() {
    els.viewApp = $("#view-app");
    els.setupBanner = $("#setup-banner");
    els.setupBannerText = $("#setup-banner-text");
    els.tabs = document.querySelectorAll(".tab");
    els.tabLetters = $("#tab-letters");
    els.tabEditor = $("#tab-editor");
    els.tabCalendar = $("#tab-calendar");
    els.tabDevices = $("#tab-devices");
    els.tabPhotos = $("#tab-photos");
    els.lettersList = $("#letters-list");
    els.lettersEmpty = $("#letters-empty");
    els.lettersFilter = $("#letters-filter");
    els.refreshLetters = $("#refresh-letters");
    els.processDueBtn = $("#process-due-btn");
    els.newLetterBtn = $("#new-letter-btn");
    els.editorTitle = $("#editor-title");
    els.editorBack = $("#editor-back");
    els.letterForm = $("#letter-form");
    els.letterId = $("#letter-id");
    els.fieldTitle = $("#field-title");
    els.fieldSubject = $("#field-subject");
    els.fieldContent = $("#field-content");
    els.fieldImage = $("#field-image");
    els.fieldAudio = $("#field-audio");
    els.removeImage = $("#remove-image");
    els.removeAudio = $("#remove-audio");
    els.currentImageLabel = $("#current-image-label");
    els.currentAudioLabel = $("#current-audio-label");
    els.fieldRecipient = $("#field-recipient");
    els.fieldStatus = $("#field-status");
    els.fieldScheduled = $("#field-scheduled");
    els.scheduleWrap = $("#schedule-wrap");
    els.contentCount = $("#content-count");
    els.saveLetter = $("#save-letter");
    els.publishNow = $("#publish-now");
    els.deleteLetter = $("#delete-letter");
    els.editorError = $("#editor-error");
    els.editorStatus = $("#editor-status");
    els.previewImage = $("#preview-image");
    els.previewAudio = $("#preview-audio");
    els.previewMedia = $("#preview-media");
    els.previewTitle = $("#preview-title");
    els.previewSubject = $("#preview-subject");
    els.previewContent = $("#preview-content");
    els.previewMeta = $("#preview-meta");
    els.calendarList = $("#calendar-list");
    els.calendarForm = $("#calendar-form");
    els.calendarEditorTitle = $("#calendar-editor-title");
    els.calendarBack = $("#calendar-back");
    els.calendarDay = $("#calendar-day");
    els.calendarTitle = $("#calendar-title");
    els.calendarMessage = $("#calendar-message");
    els.calendarCount = $("#calendar-count");
    els.calendarPublished = $("#calendar-published");
    els.calendarSave = $("#calendar-save");
    els.calendarRemove = $("#calendar-remove");
    els.calendarStatus = $("#calendar-status");
    els.calendarError = $("#calendar-error");
    els.devicesList = $("#devices-list");
    els.devicesEmpty = $("#devices-empty");
    els.refreshCalendar = $("#refresh-calendar");
    els.refreshDevices = $("#refresh-devices");
    els.photoDevice = $("#photo-device");
    els.photoRequestBtn = $("#photo-request-btn");
    els.refreshPhotos = $("#refresh-photos");
    els.photosList = $("#photos-list");
    els.photosEmpty = $("#photos-empty");
    els.tabRadio = $("#tab-radio");
    els.refreshRadio = $("#refresh-radio");
    els.endRadio = $("#end-radio");
    els.radioSession = $("#radio-session");
    els.radioForm = $("#radio-form");
    els.radioFormTitle = $("#radio-form-title");
    els.radioId = $("#radio-id");
    els.radioLink = $("#radio-link");
    els.radioVerify = $("#radio-verify");
    els.radioLinkStatus = $("#radio-link-status");
    els.radioTitle = $("#radio-title");
    els.radioArtist = $("#radio-artist");
    els.radioDedication = $("#radio-dedication");
    els.radioDedicationCount = $("#radio-dedication-count");
    els.radioCategory = $("#radio-category");
    els.radioCover = $("#radio-cover");
    els.radioSave = $("#radio-save");
    els.radioPlayNow = $("#radio-play-now");
    els.radioCancel = $("#radio-cancel");
    els.radioStatus = $("#radio-status");
    els.radioError = $("#radio-error");
    els.radioList = $("#radio-list");
    els.radioEmpty = $("#radio-empty");
    els.radioPreviewCover = $("#radio-preview-cover");
    els.radioPreviewTitle = $("#radio-preview-title");
    els.radioPreviewArtist = $("#radio-preview-artist");
    els.radioPreviewDedication = $("#radio-preview-dedication");
    els.toast = $("#toast");
  }

  function bindEvents() {
    els.tabs.forEach((tab) => tab.addEventListener("click", () => switchTab(tab.dataset.tab)));
    els.refreshLetters.addEventListener("click", () => void loadLetters());
    els.refreshCalendar.addEventListener("click", () => void loadCalendar());
    els.calendarList.addEventListener("click", onCalendarListClick);
    els.calendarDay.addEventListener("change", () => openCalendarEditor(Number(els.calendarDay.value)));
    els.calendarBack.addEventListener("click", closeCalendarEditor);
    els.calendarMessage.addEventListener("input", () => {
      els.calendarCount.textContent = String(els.calendarMessage.value.length);
    });
    els.calendarForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void saveCalendarDay();
    });
    els.calendarRemove.addEventListener("click", () => void removeCalendarDay());
    els.processDueBtn.addEventListener("click", () => void processDueLetters());
    els.refreshDevices.addEventListener("click", () => void loadDevices());
    els.refreshPhotos.addEventListener("click", () => void loadPhotos());
    els.photoRequestBtn.addEventListener("click", () => void requestPhoto());
    els.refreshRadio.addEventListener("click", () => void loadRadio());
    els.endRadio.addEventListener("click", () => void endRadioSession());
    els.radioVerify.addEventListener("click", () => void verifyRadioLink());
    els.radioList.addEventListener("click", onRadioListClick);
    els.radioForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void saveRadioTrack(false);
    });
    els.radioPlayNow.addEventListener("click", () => void saveRadioTrack(true));
    els.radioCancel.addEventListener("click", resetRadioForm);
    els.radioLink.addEventListener("input", () => {
      radioVerifiedVideoId = "";
      els.radioLinkStatus.textContent = "Pegá el enlace y verificamos el ID antes de guardar.";
    });
    els.radioDedication.addEventListener("input", () => {
      els.radioDedicationCount.textContent = String(els.radioDedication.value.length);
      updateRadioPreview();
    });
    [els.radioTitle, els.radioArtist, els.radioCover].forEach((input) =>
      input.addEventListener("input", updateRadioPreview)
    );
    els.newLetterBtn.addEventListener("click", () => openEditor(null));
    els.editorBack.addEventListener("click", () => switchTab("letters"));
    els.lettersFilter.addEventListener("change", renderLetters);
    els.lettersList.addEventListener("click", onLetterListClick);
    els.devicesList.addEventListener("click", onDeviceListClick);
    els.letterForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void saveLetter(false);
    });
    els.publishNow.addEventListener("click", () => void saveLetter(true));
    els.deleteLetter.addEventListener("click", () => void deleteLetter());
    els.fieldStatus.addEventListener("change", updateScheduleVisibility);
    els.fieldContent.addEventListener("input", () => {
      updateContentCount();
      updatePreview();
    });
    els.fieldTitle.addEventListener("input", updatePreview);
    els.fieldSubject.addEventListener("input", updatePreview);
    els.fieldScheduled.addEventListener("input", updatePreview);
    els.fieldImage.addEventListener("change", () => {
      if (els.fieldImage.files?.length) removeExistingImage = false;
      void refreshMediaPreview();
    });
    els.fieldAudio.addEventListener("change", () => {
      if (els.fieldAudio.files?.length) removeExistingAudio = false;
      void refreshMediaPreview();
    });
    els.removeImage.addEventListener("click", () => {
      els.fieldImage.value = "";
      removeExistingImage = true;
      void refreshMediaPreview();
    });
    els.removeAudio.addEventListener("click", () => {
      els.fieldAudio.value = "";
      removeExistingAudio = true;
      void refreshMediaPreview();
    });
  }

  // ---------------------------------------------------------
  // Navegación
  // ---------------------------------------------------------
  function switchTab(name) {
    els.tabs.forEach((tab) => tab.classList.toggle("is-active", tab.dataset.tab === name));
    els.tabLetters.classList.toggle("hidden", name !== "letters");
    els.tabEditor.classList.toggle("hidden", name !== "editor");
    els.tabCalendar.classList.toggle("hidden", name !== "calendar");
    els.tabRadio.classList.toggle("hidden", name !== "radio");
    els.tabDevices.classList.toggle("hidden", name !== "devices");
    els.tabPhotos.classList.toggle("hidden", name !== "photos");
    if (name === "letters") void loadLetters();
    if (name === "calendar") void loadCalendar();
    if (name === "radio") void loadRadio();
    if (name === "devices") void loadDevices();
    if (name === "photos") void loadPhotos();
  }

  async function loadAll() {
    await Promise.all([loadLetters(), loadDevices(), loadPhotos(), loadRadio()]);
    subscribeRadio();
  }

  // ---------------------------------------------------------
  // Cartas
  // ---------------------------------------------------------
  async function loadLetters() {
    const { data, error } = await supabase
      .from("secret_letters")
      .select(
        "id,notification_title,subject,content,image_path,audio_path,status," +
          "created_at,updated_at,published_at,scheduled_at,recipient_id,created_by"
      )
      .order("created_at", { ascending: false });

    if (error) {
      handleDataError(error, "No pudimos cargar las cartas.");
      letters = [];
      renderLetters();
      return;
    }

    letters = data || [];

    const reads = await supabase.from("letter_reads").select("letter_id").limit(10000);
    readCounts = new Map();
    if (!reads.error) {
      for (const row of reads.data || []) {
        readCounts.set(row.letter_id, (readCounts.get(row.letter_id) || 0) + 1);
      }
    }

    renderLetters();
  }

  function renderLetters() {
    const filter = els.lettersFilter.value;
    const visible = letters.filter((letter) => filter === "all" || letter.status === filter);
    els.lettersEmpty.classList.toggle("hidden", visible.length > 0);
    els.lettersList.innerHTML = visible.map(letterCardHtml).join("");
  }

  function letterCardHtml(letter) {
    const status = letter.status || "draft";
    const reads = readCounts.get(letter.id) || 0;
    const date = letter.published_at || letter.scheduled_at || letter.created_at;
    return `
      <article class="letter-card is-${escapeAttr(status)}" data-letter-id="${escapeAttr(letter.id)}" tabindex="0">
        <div class="row">
          <span class="badge badge-${escapeAttr(status)}">${escapeHtml(statusLabel(status))}</span>
          ${reads ? `<span class="badge">${reads} leída${reads === 1 ? "" : "s"}</span>` : ""}
        </div>
        <h3>${escapeHtml(letter.notification_title || "Sin título")}</h3>
        <p class="subject">${escapeHtml(letter.subject || "")}</p>
        <div class="meta">
          <span class="tiny muted">${escapeHtml(formatDate(date))}</span>
          ${letter.recipient_id ? `<span class="tiny muted">· ${escapeHtml(shortId(letter.recipient_id))}</span>` : `<span class="tiny muted">· todas</span>`}
        </div>
      </article>
    `;
  }

  function onLetterListClick(event) {
    const card = event.target.closest("[data-letter-id]");
    if (!card) return;
    openEditor(card.dataset.letterId);
  }

  function openEditor(id) {
    const letter = id ? letters.find((item) => item.id === id) : null;
    editingId = letter?.id || null;
    currentLetter = letter || null;
    signedUrlCache = new Map();
    removeExistingImage = false;
    removeExistingAudio = false;
    revokePreviewUrls();

    els.letterId.value = editingId || "";
    els.editorTitle.textContent = letter ? "Editar carta" : "Nueva carta";
    els.fieldTitle.value = letter?.notification_title || "";
    els.fieldSubject.value = letter?.subject || "";
    els.fieldContent.value = letter?.content || "";
    els.fieldImage.value = "";
    els.fieldAudio.value = "";
    els.fieldStatus.value = letter?.status || "draft";
    els.fieldScheduled.value = letter?.scheduled_at ? toLocalInputValue(letter.scheduled_at) : "";
    buildRecipientOptions(letter?.recipient_id || "");
    updateContentCount();
    updateScheduleVisibility();
    updatePreview();
    refreshMediaPreview();
    els.editorError.classList.add("hidden");
    els.editorError.textContent = "";
    els.deleteLetter.classList.toggle("hidden", !letter);
    els.editorStatus.textContent = letter
      ? `Creada ${formatDate(letter.created_at)} · Estado: ${statusLabel(letter.status)}`
      : "Se va a guardar como borrador hasta que la publiques.";
    switchTab("editor");
  }

  function buildRecipientOptions(selected) {
    const options = ['<option value="">Todas las destinatarias aprobadas</option>'];
    const seen = new Set();
    for (const device of devices) {
      if (!device.approved || !device.user_id || seen.has(device.user_id)) continue;
      seen.add(device.user_id);
      const name = device.device_name || "Dispositivo";
      options.push(
        `<option value="${escapeAttr(device.user_id)}">${escapeHtml(name)} · ${escapeHtml(shortId(device.user_id))}</option>`
      );
    }
    if (selected && !seen.has(selected)) {
      options.push(
        `<option value="${escapeAttr(selected)}">Destinataria ${escapeHtml(shortId(selected))}</option>`
      );
    }
    els.fieldRecipient.innerHTML = options.join("");
    els.fieldRecipient.value = selected || "";
  }

  function updateScheduleVisibility() {
    els.scheduleWrap.classList.toggle("hidden", els.fieldStatus.value !== "scheduled");
  }

  function updateContentCount() {
    els.contentCount.textContent = String(els.fieldContent.value.length);
  }

  function updatePreview() {
    els.previewTitle.textContent = els.fieldTitle.value.trim() || "Llegó una cartita para vos";
    els.previewSubject.textContent = els.fieldSubject.value.trim() || "Abrí el buzón cuando puedas";
    els.previewContent.textContent = els.fieldContent.value.trim() || "El contenido de la carta se va a ver acá.";
    const status = els.fieldStatus.value;
    const scheduled = els.fieldScheduled.value;
    const parts = [statusLabel(status)];
    if (status === "scheduled" && scheduled) parts.push(formatDate(new Date(scheduled).toISOString()));
    if (els.fieldRecipient.value) parts.push(shortId(els.fieldRecipient.value));
    else parts.push("todas las destinatarias");
    els.previewMeta.textContent = parts.join(" · ");
  }

  function revokePreviewUrls() {
    for (const url of previewObjectUrls) URL.revokeObjectURL(url);
    previewObjectUrls = [];
  }

  async function refreshMediaPreview() {
    revokePreviewUrls();
    const imageFile = els.fieldImage.files?.[0];
    const audioFile = els.fieldAudio.files?.[0];

    let imageUrl = null;
    let audioUrl = null;

    if (imageFile) {
      imageUrl = URL.createObjectURL(imageFile);
      previewObjectUrls.push(imageUrl);
      els.currentImageLabel.textContent = imageFile.name;
      els.removeImage.classList.remove("hidden");
    } else if (!removeExistingImage && currentLetter?.image_path) {
      imageUrl = await getSignedUrl(currentLetter.image_path);
      els.currentImageLabel.textContent = "Imagen adjunta guardada.";
      els.removeImage.classList.remove("hidden");
    } else {
      els.currentImageLabel.textContent = "Máx. 12 MB.";
      els.removeImage.classList.add("hidden");
    }

    if (audioFile) {
      audioUrl = URL.createObjectURL(audioFile);
      previewObjectUrls.push(audioUrl);
      els.currentAudioLabel.textContent = audioFile.name;
      els.removeAudio.classList.remove("hidden");
    } else if (!removeExistingAudio && currentLetter?.audio_path) {
      audioUrl = await getSignedUrl(currentLetter.audio_path);
      els.currentAudioLabel.textContent = "Audio adjunto guardado.";
      els.removeAudio.classList.remove("hidden");
    } else {
      els.currentAudioLabel.textContent = "Máx. 24 MB.";
      els.removeAudio.classList.add("hidden");
    }

    els.previewImage.classList.toggle("hidden", !imageUrl);
    if (imageUrl) els.previewImage.src = imageUrl;
    else els.previewImage.removeAttribute("src");

    els.previewAudio.classList.toggle("hidden", !audioUrl);
    if (audioUrl) els.previewAudio.src = audioUrl;
    else els.previewAudio.removeAttribute("src");

    els.previewMedia.classList.toggle("hidden", !imageUrl && !audioUrl);
  }

  async function getSignedUrl(path) {
    if (!path) return null;
    const cached = signedUrlCache.get(path);
    if (cached && cached.expiresAt > Date.now() + 60_000) return cached.url;
    const { data, error } = await supabase.storage
      .from(config.lettersBucket || "letters")
      .createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) return null;
    signedUrlCache.set(path, { url: data.signedUrl, expiresAt: Date.now() + 3600_000 });
    return data.signedUrl;
  }

  async function sendPushForLetter(letterId) {
    const response = await fetch(
      `${config.supabaseUrl}/functions/v1/send-letter-notification`,
      {
        method: "POST",
        headers: {
          apikey: config.supabaseKey,
          Authorization: `Bearer ${config.supabaseKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ letter_id: letterId })
      }
    );
    const raw = await response.text();
    let data = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      data = { error: raw || "respuesta no JSON" };
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${data.error || data.message || raw}`);
    }
    if (data.status === "failed" || data.error) {
      throw new Error(data.error || `Estado ${data.status || "desconocido"}`);
    }
    return data;
  }

  async function saveLetter(publishNow) {
    clearEditorError();

    const title = els.fieldTitle.value.trim();
    const subject = els.fieldSubject.value.trim();
    const content = els.fieldContent.value.trim();
    let status = publishNow ? "published" : els.fieldStatus.value;
    const scheduledValue = els.fieldScheduled.value;

    if (!title) return editorError("Escribí el título de la notificación.");
    if (!subject) return editorError("Escribí el asunto.");
    if (!content) return editorError("La carta necesita contenido.");
    if (title.length > 120) return editorError("El título supera los 120 caracteres.");
    if (subject.length > 160) return editorError("El asunto supera los 160 caracteres.");
    if (status === "scheduled" && !scheduledValue) {
      return editorError("Elegí la fecha y hora de publicación.");
    }
    if (status === "scheduled") {
      const when = new Date(scheduledValue);
      if (Number.isNaN(when.getTime())) return editorError("La fecha programada no es válida.");
      if (when.getTime() < Date.now() - 60_000) return editorError("La fecha programada ya pasó.");
    }

    const imageFile = els.fieldImage.files?.[0] || null;
    const audioFile = els.fieldAudio.files?.[0] || null;
    if (imageFile && imageFile.size > MAX_IMAGE_BYTES) return editorError("La imagen supera los 12 MB.");
    if (audioFile && audioFile.size > MAX_AUDIO_BYTES) return editorError("El audio supera los 24 MB.");

    const id = editingId || newId();
    const bucket = config.lettersBucket || "letters";
    const previousImagePath = currentLetter?.image_path || null;
    const previousAudioPath = currentLetter?.audio_path || null;
    let imagePath = removeExistingImage ? null : previousImagePath;
    let audioPath = removeExistingAudio ? null : previousAudioPath;
    const pathsToDelete = [];

    setEditorBusy(true, publishNow ? "Publicando..." : "Guardando...");
    try {
      if (imageFile) {
        imagePath = await uploadMedia(bucket, id, "image", imageFile);
        if (previousImagePath && previousImagePath !== imagePath) pathsToDelete.push(previousImagePath);
      } else if (removeExistingImage && previousImagePath) {
        pathsToDelete.push(previousImagePath);
      }
      if (audioFile) {
        audioPath = await uploadMedia(bucket, id, "audio", audioFile);
        if (previousAudioPath && previousAudioPath !== audioPath) pathsToDelete.push(previousAudioPath);
      } else if (removeExistingAudio && previousAudioPath) {
        pathsToDelete.push(previousAudioPath);
      }

      const payload = {
        notification_title: title,
        subject,
        content,
        image_path: imagePath,
        audio_path: audioPath,
        status,
        scheduled_at: status === "scheduled" ? new Date(scheduledValue).toISOString() : null,
        recipient_id: els.fieldRecipient.value || null
      };

      if (status === "published") {
        payload.published_at = currentLetter?.published_at || new Date().toISOString();
      } else if (status === "scheduled") {
        payload.published_at = null;
      } else if (status === "draft") {
        payload.published_at = null;
      } else if (status === "archived") {
        payload.published_at = currentLetter?.published_at || null;
        payload.scheduled_at = null;
      }

      let result;
      if (editingId) {
        result = await supabase
          .from("secret_letters")
          .update(payload)
          .eq("id", editingId)
          .select()
          .single();
      } else {
        result = await supabase
          .from("secret_letters")
          .insert({ id, ...payload })
          .select()
          .single();
      }

      if (result.error) {
        handleDataError(result.error, "No pudimos guardar la carta.");
        return;
      }

      editingId = result.data.id;
      currentLetter = result.data;
      removeExistingImage = false;
      removeExistingAudio = false;
      if (pathsToDelete.length) {
        await supabase.storage.from(bucket).remove(pathsToDelete);
      }
      els.letterId.value = editingId;
      els.editorTitle.textContent = "Editar carta";
      els.deleteLetter.classList.remove("hidden");
      els.fieldImage.value = "";
      els.fieldAudio.value = "";
      await refreshMediaPreview();
      await loadLetters();
      updatePreview();

      if (status === "published") {
        try {
          const push = await sendPushForLetter(result.data.id);
          const suffix =
            push.status === "sent"
              ? " · aviso push enviado"
              : push.status === "already_sent"
                ? " · aviso ya enviado"
                : ` · aviso: ${push.status || "desconocido"}`;
          showToast(`Carta publicada${suffix}.`);
          els.editorStatus.textContent = `Publicada ${formatDate(currentLetter.published_at)}${suffix}.`;
        } catch (error) {
          const detail = error?.message || String(error);
          showToast(`Carta publicada, pero falló el aviso push: ${detail}`, true);
          els.editorStatus.textContent = `Publicada ${formatDate(currentLetter.published_at)} · error en push: ${detail}`;
        }
      } else {
        showToast("Carta guardada.");
        els.editorStatus.textContent = `Guardada ${formatDate(new Date().toISOString())} · Estado: ${statusLabel(currentLetter.status)}`;
      }
    } catch (error) {
      editorError(error?.message || "No pudimos guardar la carta.");
    } finally {
      setEditorBusy(false);
    }
  }

  async function uploadMedia(bucket, letterId, kind, file) {
    const ext = extensionFor(file, kind);
    const path = `${letterId}/${kind}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from(bucket).upload(path, file, {
      upsert: true,
      contentType: file.type || (kind === "image" ? "image/jpeg" : "audio/mpeg"),
      cacheControl: "3600"
    });
    if (error) {
      if (/bucket not found/i.test(error.message)) {
        throw new Error(`No existe el bucket privado "${bucket}". Aplicá supabase/secret_letters.sql.`);
      }
      if (/row-level security|policy/i.test(error.message)) {
        throw new Error("Supabase rechazó la subida. Verificá que tu usuario sea admin y que el bucket sea privado.");
      }
      throw new Error("No pudimos subir " + (kind === "image" ? "la imagen" : "el audio") + ": " + error.message);
    }
    return path;
  }

  function extensionFor(file, kind) {
    const name = file.name || "";
    const match = name.match(/\.([a-zA-Z0-9]{1,8})$/);
    if (match) return match[1].toLowerCase();
    const type = (file.type || "").split("/")[1] || "";
    const clean = type.replace(/[^a-z0-9]/gi, "").toLowerCase();
    if (clean) return clean === "mpeg" ? "mp3" : clean;
    return kind === "image" ? "jpg" : "mp3";
  }

  async function processDueLetters() {
    els.processDueBtn.disabled = true;
    try {
      const { data, error } = await supabase.rpc("publish_due_letters");
      if (error) {
        if (isPermissionError(error)) {
          els.setupBanner.classList.remove("hidden");
          els.setupBannerText.textContent =
            "Falta permiso para publicar programadas: aplicá supabase/secret_letters_sin_firebase.sql en el SQL Editor.";
          showToast("Supabase todavía no permite publicar las cartas programadas.", true);
          return;
        }
        handleDataError(error, "No pudimos publicar las cartas programadas.");
        return;
      }
      const published = Array.isArray(data) ? data : [];
      if (published.length) {
        let notified = 0;
        for (const id of published) {
          try {
            await sendPushForLetter(id);
            notified += 1;
          } catch (error) {
            showToast(`No se pudo avisar la carta ${id}: ${error?.message || error}`, true);
          }
        }
        showToast(
          notified
            ? `Se publicaron ${published.length} carta(s) y se enviaron ${notified} aviso(s) push.`
            : `Se publicaron ${published.length} carta(s), pero no se pudo enviar el aviso push.`
        );
      } else {
        showToast("No hay cartas programadas vencidas por ahora.");
      }
      await loadLetters();
    } catch (error) {
      showToast("Error revisando cartas programadas: " + (error?.message || error), true);
    } finally {
      els.processDueBtn.disabled = false;
    }
  }

  async function deleteLetter() {
    if (!editingId) return;
    if (!window.confirm("¿Eliminar esta carta y sus archivos? Esta acción no se puede deshacer.")) return;
    const paths = [currentLetter?.image_path, currentLetter?.audio_path].filter(Boolean);
    if (paths.length) {
      await supabase.storage.from(config.lettersBucket || "letters").remove(paths);
    }
    const { error } = await supabase.from("secret_letters").delete().eq("id", editingId);
    if (error) {
      handleDataError(error, "No pudimos eliminar la carta.");
      return;
    }
    showToast("Carta eliminada.");
    editingId = null;
    currentLetter = null;
    await loadLetters();
    switchTab("letters");
  }

  // ---------------------------------------------------------
  // Calendario (días 1–31)
  // ---------------------------------------------------------
  async function loadCalendar() {
    const { data, error } = await supabase
      .from("calendar_letters")
      .select("day,title,message,is_published,updated_at")
      .order("day", { ascending: true });

    if (error) {
      handleDataError(error, "No pudimos cargar el calendario.");
      if (isMissingSchema(error)) {
        els.setupBanner.classList.remove("hidden");
        els.setupBannerText.textContent =
          "Falta la tabla del calendario: aplicá supabase/calendar_letters.sql y supabase/calendar_letters_open_panel.sql en el SQL Editor.";
      }
      calendarDays = new Map();
    } else {
      calendarDays = new Map((data || []).map((row) => [row.day, row]));
    }

    buildCalendarDayOptions();
    renderCalendar();
  }

  function buildCalendarDayOptions() {
    const options = [];
    for (let day = 1; day <= 31; day += 1) {
      options.push(`<option value="${day}">Día ${day}</option>`);
    }
    els.calendarDay.innerHTML = options.join("");
    if (calendarEditingDay) els.calendarDay.value = String(calendarEditingDay);
  }

  function renderCalendar() {
    const cards = [];
    for (let day = 1; day <= 31; day += 1) {
      const row = calendarDays.get(day);
      const state = !row ? "empty" : row.is_published ? "published" : "hidden";
      const badge =
        state === "published"
          ? '<span class="badge badge-published">Publicado</span>'
          : state === "hidden"
            ? '<span class="badge">Oculto</span>'
            : '<span class="badge">Sin carta</span>';
      const title = row?.title || "La app usa el texto incluido (sin editar).";
      const meta = row?.updated_at
        ? `Editado ${formatDate(row.updated_at)}`
        : "Todavía no tiene carta propia.";
      cards.push(`
        <article class="letter-card is-${state}" data-calendar-day="${day}" tabindex="0">
          <div class="row">
            <span class="badge badge-day">Día ${day}</span>
            ${badge}
          </div>
          <h3>${escapeHtml(title)}</h3>
          <div class="meta">
            <span class="tiny muted">${escapeHtml(meta)}</span>
          </div>
        </article>
      `);
    }
    els.calendarList.innerHTML = cards.join("");
  }

  function onCalendarListClick(event) {
    const card = event.target.closest("[data-calendar-day]");
    if (!card) return;
    openCalendarEditor(Number(card.dataset.calendarDay));
  }

  function openCalendarEditor(day) {
    const safeDay = Math.min(31, Math.max(1, Number(day) || 1));
    calendarEditingDay = safeDay;
    const row = calendarDays.get(safeDay);
    els.calendarDay.value = String(safeDay);
    els.calendarEditorTitle.textContent = `Día ${safeDay}`;
    els.calendarTitle.value = row?.title || "";
    els.calendarMessage.value = row?.message || "";
    els.calendarPublished.checked = row ? Boolean(row.is_published) : true;
    els.calendarCount.textContent = String(els.calendarMessage.value.length);
    els.calendarRemove.classList.toggle("hidden", !row);
    els.calendarStatus.textContent = row
      ? `Guardado ${formatDate(row.updated_at)} · ${row.is_published ? "visible en la app" : "oculto (la app usa su texto)"}`
      : "Este día todavía no tiene carta propia en la base.";
    clearCalendarError();
    els.calendarForm.classList.remove("hidden");
    els.calendarForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function closeCalendarEditor() {
    calendarEditingDay = null;
    els.calendarForm.classList.add("hidden");
    clearCalendarError();
  }

  async function saveCalendarDay() {
    clearCalendarError();
    if (!calendarEditingDay) return;
    const day = Number(els.calendarDay.value) || calendarEditingDay;
    const title = els.calendarTitle.value.trim();
    const message = els.calendarMessage.value.trim();

    if (!title) return calendarError("Escribí el título de la carta.");
    if (!message) return calendarError("La carta necesita texto.");
    if (title.length > 200) return calendarError("El título supera los 200 caracteres.");
    if (message.length > 20000) return calendarError("El mensaje supera los 20000 caracteres.");

    els.calendarSave.disabled = true;
    try {
      const { error } = await supabase.from("calendar_letters").upsert(
        {
          day,
          title,
          message,
          is_published: els.calendarPublished.checked
        },
        { onConflict: "day" }
      );

      if (error) {
        handleDataError(error, "No pudimos guardar el día.");
        return;
      }

      calendarEditingDay = day;
      await loadCalendar();
      openCalendarEditor(day);
      showToast(`Día ${day} guardado. La app lo muestra al instante.`);
      els.calendarStatus.textContent = `Guardado ${formatDate(new Date().toISOString())} · ${
        els.calendarPublished.checked ? "visible en la app" : "oculto (la app usa su texto)"
      }`;
    } catch (error) {
      calendarError(error?.message || "No pudimos guardar el día.");
    } finally {
      els.calendarSave.disabled = false;
    }
  }

  async function removeCalendarDay() {
    const day = Number(els.calendarDay.value) || calendarEditingDay;
    if (!day) return;
    if (
      !window.confirm(
        `¿Quitar la carta del día ${day}? La app va a mostrar otra vez el texto que ya trae instalado.`
      )
    ) {
      return;
    }
    els.calendarRemove.disabled = true;
    try {
      const { error } = await supabase.from("calendar_letters").delete().eq("day", day);
      if (error) {
        handleDataError(error, "No pudimos quitar el día.");
        return;
      }
      await loadCalendar();
      calendarEditingDay = null;
      els.calendarForm.classList.add("hidden");
      showToast(`Día ${day} eliminado.`);
    } finally {
      els.calendarRemove.disabled = false;
    }
  }

  function calendarError(message) {
    els.calendarError.textContent = message;
    els.calendarError.classList.remove("hidden");
    showToast(message, true);
  }

  function clearCalendarError() {
    els.calendarError.textContent = "";
    els.calendarError.classList.add("hidden");
  }

  // ---------------------------------------------------------
  // Dispositivos
  // ---------------------------------------------------------
  async function loadDevices() {
    let { data, error } = await supabase
      .from("recipient_devices")
      .select("id,user_id,device_name,platform,fcm_token,approved,photo_allowed,last_seen_at,created_at")
      .order("created_at", { ascending: false });

    if (error && (error.code === "42703" || /photo_allowed/i.test(error.message || ""))) {
      ({ data, error } = await supabase
        .from("recipient_devices")
        .select("id,user_id,device_name,platform,fcm_token,approved,last_seen_at,created_at")
        .order("created_at", { ascending: false }));
    }

    if (error) {
      handleDataError(error, "No pudimos cargar los dispositivos.");
      devices = [];
      renderDevices();
      return;
    }
    devices = data || [];
    renderDevices();
    buildPhotoDeviceOptions();
    if (editingId) buildRecipientOptions(els.fieldRecipient.value);
  }

  function renderDevices() {
    els.devicesEmpty.classList.toggle("hidden", devices.length > 0);
    els.devicesList.innerHTML = devices.map(deviceCardHtml).join("");
  }

  function deviceCardHtml(device) {
    const approved = Boolean(device.approved);
    const photoAllowed = Boolean(device.photo_allowed);
    return `
      <article class="device-card">
        <div class="row">
          <span class="badge ${approved ? "badge-sent" : "badge-failed"}">${approved ? "Aprobado" : "Pendiente"}</span>
          <span class="badge ${photoAllowed ? "badge-sent" : "badge-failed"}">Foto ${photoAllowed ? "sí" : "no"}</span>
          <span class="badge">${escapeHtml(device.platform || "android")}</span>
        </div>
        <h3>${escapeHtml(device.device_name || "Dispositivo sin nombre")}</h3>
        <div class="device-meta">
          <div>Usuario: ${escapeHtml(shortId(device.user_id))}</div>
          <div>Última conexión: ${escapeHtml(formatDate(device.last_seen_at))}</div>
          <div>Token FCM: ${device.fcm_token ? "registrado" : "sin token"}</div>
        </div>
        <div class="row">
          <button class="btn ${approved ? "btn-ghost" : "btn-gold"}" type="button"
            data-device-id="${escapeAttr(device.id)}" data-approved="${approved ? "false" : "true"}">
            ${approved ? "Revocar" : "Aprobar"}
          </button>
          <button class="btn ${photoAllowed ? "btn-ghost" : "btn-gold"}" type="button"
            data-photo-device-id="${escapeAttr(device.id)}" data-photo-allowed="${photoAllowed ? "false" : "true"}"
            ${approved ? "" : "disabled"}>
            ${photoAllowed ? "Quitar foto" : "Autorizar foto"}
          </button>
          <button class="btn btn-danger" type="button"
            data-delete-device-id="${escapeAttr(device.id)}"
            data-delete-device-name="${escapeAttr(device.device_name || "Dispositivo sin nombre")}">
            Borrar
          </button>
        </div>
      </article>
    `;
  }

  async function onDeviceListClick(event) {
    const deleteButton = event.target.closest("[data-delete-device-id]");
    if (deleteButton) {
      const name = deleteButton.dataset.deleteDeviceName || "este dispositivo";
      if (
        !window.confirm(
          `¿Borrar "${name}"?\n\nSe va a quitar de la lista y va a dejar de recibir cartas y pedidos de foto hasta que la app se vuelva a registrar. No se puede deshacer.`
        )
      ) {
        return;
      }
      deleteButton.disabled = true;
      try {
        await callBetaPhoto("delete-device", { device_id: deleteButton.dataset.deleteDeviceId });
      } catch (error) {
        deleteButton.disabled = false;
        handleDataError(error, "No pudimos borrar el dispositivo.");
        return;
      }
      deleteButton.disabled = false;
      showToast("Dispositivo borrado.");
      await loadDevices();
      return;
    }

    const photoButton = event.target.closest("[data-photo-device-id]");
    if (photoButton) {
      photoButton.disabled = true;
      const photoAllowed = photoButton.dataset.photoAllowed === "true";
      const { error } = await supabase
        .from("recipient_devices")
        .update({ photo_allowed: photoAllowed })
        .eq("id", photoButton.dataset.photoDeviceId);
      photoButton.disabled = false;
      if (error) {
        handleDataError(error, "No pudimos actualizar el permiso de foto.");
        return;
      }
      showToast(photoAllowed ? "Foto autorizada." : "Permiso de foto quitado.");
      await loadDevices();
      return;
    }

    const button = event.target.closest("[data-device-id]");
    if (!button) return;
    button.disabled = true;
    const approved = button.dataset.approved === "true";
    const { error } = await supabase
      .from("recipient_devices")
      .update({ approved })
      .eq("id", button.dataset.deviceId);
    button.disabled = false;
    if (error) {
      handleDataError(error, "No pudimos actualizar el dispositivo.");
      return;
    }
    showToast(approved ? "Dispositivo aprobado." : "Dispositivo revocado.");
    await loadDevices();
  }

  async function callBetaPhoto(action, body = {}) {
    const response = await fetch(
      `${config.supabaseUrl}/functions/v1/beta-photo`,
      {
        method: "POST",
        headers: {
          apikey: config.supabaseKey,
          Authorization: `Bearer ${config.supabaseKey}`,
          "Content-Type": "application/json",
          "x-action": action
        },
        body: JSON.stringify(body)
      }
    );
    const raw = await response.text();
    let data = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      data = { error: raw || "respuesta no JSON" };
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${data.error || raw}`);
    }
    if (data.error) {
      throw new Error(data.error);
    }
    return data;
  }

  function buildPhotoDeviceOptions() {
    const previous = els.photoDevice.value;
    const eligible = devices.filter((device) => device.approved && device.photo_allowed && device.fcm_token);
    els.photoDevice.innerHTML = eligible
      .map((device) => `<option value="${escapeAttr(device.id)}">${escapeHtml(device.device_name || shortId(device.id))}</option>`)
      .join("");
    if (eligible.some((device) => device.id === previous)) {
      els.photoDevice.value = previous;
    }
    els.photoRequestBtn.disabled = eligible.length === 0;
  }

  async function loadPhotos() {
    clearPhotoTimers();
    try {
      const data = await callBetaPhoto("list");
      photoRequests = Array.isArray(data.items) ? data.items : [];
    } catch (error) {
      photoRequests = [];
      showToast("No pudimos cargar las fotos: " + (error?.message || ""), true);
    }
    buildPhotoDeviceOptions();
    renderPhotos();

    const now = Date.now();
    const soonest = photoRequests
      .filter((item) => item.status === "captured" && item.expires_at)
      .map((item) => new Date(item.expires_at).getTime() - now)
      .filter((ms) => Number.isFinite(ms) && ms > 0);
    if (soonest.length) {
      photoRefreshTimer = setTimeout(() => void loadPhotos(), Math.min(...soonest) + 500);
    }
    if (!els.tabPhotos.classList.contains("hidden")) {
      photoPollTimer = setInterval(() => void loadPhotos(), 5000);
    }
  }

  function clearPhotoTimers() {
    if (photoRefreshTimer) {
      clearTimeout(photoRefreshTimer);
      photoRefreshTimer = null;
    }
    if (photoPollTimer) {
      clearInterval(photoPollTimer);
      photoPollTimer = null;
    }
  }

  function renderPhotos() {
    els.photosEmpty.classList.toggle("hidden", photoRequests.length > 0);
    els.photosList.innerHTML = photoRequests.map(photoCardHtml).join("");
  }

  function photoCardHtml(item) {
    const device = devices.find((row) => row.id === item.device_id);
    const deviceName = device?.device_name || shortId(item.device_id);
    const secondsLeft = item.expires_at
      ? Math.max(0, Math.ceil((new Date(item.expires_at).getTime() - Date.now()) / 1000))
      : 0;
    const image = item.photo_url
      ? `<img src="${escapeAttr(item.photo_url)}" alt="Foto enviada por ${escapeAttr(deviceName)}" />`
      : "";
    const countdown = item.status === "captured"
      ? `<span class="countdown">Se borra en ${secondsLeft}s</span>`
      : "";
    const error = item.error_message
      ? `<div class="error">${escapeHtml(item.error_message)}</div>`
      : "";
    return `
      <article class="photo-card">
        <div class="row">
          <span class="badge ${item.status === "captured" ? "badge-sent" : item.status === "failed" ? "badge-failed" : ""}">${escapeHtml(photoStatusLabel(item.status))}</span>
          ${countdown}
        </div>
        <h3>${escapeHtml(deviceName)}</h3>
        <p class="device-meta">Pedido: ${escapeHtml(formatDate(item.requested_at))} · Captura: ${escapeHtml(formatDate(item.captured_at))}</p>
        ${image}
        ${error}
      </article>
    `;
  }

  function photoStatusLabel(status) {
    return {
      pending: "Esperando foto",
      captured: "Foto recibida",
      expired: "Borrada",
      failed: "Falló"
    }[status] || status || "Pendiente";
  }

  async function requestPhoto() {
    const deviceId = els.photoDevice.value;
    if (!deviceId) {
      showToast("Elegí un dispositivo autorizado.", true);
      return;
    }
    els.photoRequestBtn.disabled = true;
    try {
      const data = await callBetaPhoto("request", { device_id: deviceId });
      showToast("Pedido enviado a " + (data.device_name || "la beta") + ".");
      await loadPhotos();
    } catch (error) {
      showToast("No pudimos pedir la foto: " + (error?.message || ""), true);
      els.photoRequestBtn.disabled = false;
    }
  }

  // ---------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------
  function setEditorBusy(busy, label) {
    els.saveLetter.disabled = busy;
    els.publishNow.disabled = busy;
    els.deleteLetter.disabled = busy;
    if (busy && label) {
      els.saveLetter.dataset.original = els.saveLetter.textContent;
      els.saveLetter.textContent = label;
    } else if (els.saveLetter.dataset.original) {
      els.saveLetter.textContent = els.saveLetter.dataset.original;
      delete els.saveLetter.dataset.original;
    }
  }

  function editorError(message) {
    els.editorError.textContent = message;
    els.editorError.classList.remove("hidden");
    showToast(message, true);
  }

  function clearEditorError() {
    els.editorError.textContent = "";
    els.editorError.classList.add("hidden");
  }

  // ---------------------------------------------------------
  // Radio Cachetoncita
  // ---------------------------------------------------------
  const RADIO_CATEGORIES = {
    para_mi_cachetoncita: "Para mi cachetoncita",
    cuando_me_extranes: "Cuando me extrañes",
    para_sonreir: "Para sonreír",
    nuestra_coleccion: "Nuestra colección",
    canciones_sorpresa: "Canciones sorpresa",
    especial_de_medianoche: "Especial de medianoche"
  };

  const RADIO_STATUS = {
    idle: "Radio apagada",
    invited: "Invitación enviada",
    live: "EN VIVO",
    ended: "Sesión terminada"
  };

  async function loadRadio() {
    const [tracksResult, sessionResult, profilesResult] = await Promise.all([
      supabase
        .from("radio_tracks")
        .select("id,youtube_video_id,youtube_url,title,artist,cover_url,dedication,category,added_by,added_by_name,status,played_at,created_at,updated_at")
        .order("created_at", { ascending: false }),
      supabase
        .from("radio_session")
        .select("status,invited_by,invited_user,host_user,guest_user,invite_expires_at,current_track_id,playback_started_at,is_paused,position_ms,updated_at")
        .eq("id", 1)
        .maybeSingle(),
      supabase.from("radio_profiles").select("user_id,display_name,fcm_token")
    ]);

    if (tracksResult.error) {
      handleDataError(tracksResult.error, "No pudimos cargar la radio.");
      if (isMissingSchema(tracksResult.error)) {
        els.setupBanner.classList.remove("hidden");
        els.setupBannerText.textContent =
          "Falta la radio: aplicá supabase/radio.sql en el SQL Editor y desplegá las funciones radio-search y radio-invite.";
      }
      radioTracks = [];
    } else {
      radioTracks = tracksResult.data || [];
    }

    radioSession = sessionResult.error ? null : sessionResult.data;
    radioProfiles = new Map(
      (profilesResult.data || []).map((row) => [row.user_id, row.display_name || "Alguien"])
    );

    renderRadioSession();
    renderRadioTracks();
  }

  function subscribeRadio() {
    if (radioRealtime) return;
    radioRealtime = supabase
      .channel("panel-radio")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "radio_tracks" },
        scheduleRadioRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "radio_session" },
        scheduleRadioRefresh
      )
      .subscribe();
  }

  function scheduleRadioRefresh() {
    clearTimeout(radioRefreshTimer);
    radioRefreshTimer = setTimeout(() => void loadRadio(), 700);
  }

  function radioPersonName(userId) {
    if (!userId) return null;
    return radioProfiles.get(userId) || `Dispositivo ${shortId(userId)}`;
  }

  function renderRadioSession() {
    const session = radioSession;
    if (!session) {
      els.radioSession.innerHTML = '<span class="badge">Sin sesión</span>';
      return;
    }
    const status = session.status || "idle";
    const current = radioTracks.find((track) => track.id === session.current_track_id);
    const host = radioPersonName(session.host_user);
    const guest = radioPersonName(session.guest_user);
    const live = status === "live";
    const parts = [];

    if (live && current) {
      parts.push(`
        <div class="radio-live-track">
          <span class="radio-equalizer" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
          <div>
            <p class="tiny muted">Sonando ahora</p>
            <h3>${escapeHtml(current.title)}</h3>
            <p class="tiny muted">${escapeHtml(current.artist || "")}${current.added_by_name ? ` · la puso ${escapeHtml(current.added_by_name)}` : ""}</p>
          </div>
        </div>
      `);
    }

    const people = [host, guest].filter(Boolean).join(" y ");
    els.radioSession.innerHTML = `
      <div class="row radio-session-head">
        <span class="badge ${live ? "badge-live" : ""}">${live ? "● " : ""}${escapeHtml(RADIO_STATUS[status] || status)}</span>
        ${people ? `<span class="tiny muted">${escapeHtml(people)}</span>` : ""}
        ${session.is_paused ? '<span class="badge">Pausada</span>' : ""}
        <span class="tiny muted right">Actualizada ${escapeHtml(formatDate(session.updated_at))}</span>
      </div>
      ${parts.join("")}
    `;
  }

  function renderRadioTracks() {
    els.radioEmpty.classList.toggle("hidden", radioTracks.length > 0);
    const ordered = [...radioTracks].sort((a, b) => {
      const rank = (track) => (track.status === "playing" ? 0 : track.status === "queued" ? 1 : 2);
      return rank(a) - rank(b) || new Date(a.created_at) - new Date(b.created_at);
    });

    els.radioList.innerHTML = ordered
      .map((track) => {
        const cover = track.cover_url
          ? `<img class="radio-cover" src="${escapeAttr(track.cover_url)}" alt="" loading="lazy" />`
          : '<div class="radio-cover radio-cover-empty">♫</div>';
        const state =
          track.status === "playing"
            ? '<span class="badge badge-live">Sonando</span>'
            : track.status === "played"
              ? '<span class="badge">Ya sonó</span>'
              : '<span class="badge">En cola</span>';
        return `
          <article class="letter-card radio-card" data-radio-track="${escapeAttr(track.id)}">
            <div class="radio-card-body">
              ${cover}
              <div class="radio-card-main">
                <div class="row">${state}<span class="badge">${escapeHtml(RADIO_CATEGORIES[track.category] || track.category)}</span></div>
                <h3>${escapeHtml(track.title)}</h3>
                <p class="subject">${escapeHtml(track.artist || "")}</p>
                ${track.dedication ? `<p class="tiny muted radio-dedication">${escapeHtml(track.dedication)}</p>` : ""}
                <div class="meta">
                  <span class="tiny muted">La puso ${escapeHtml(track.added_by_name || "alguien")} · ${escapeHtml(formatDate(track.created_at))}</span>
                </div>
              </div>
            </div>
            <div class="row radio-actions">
              ${track.status === "queued" ? `<button class="btn btn-ghost btn-mini" type="button" data-radio-play="${escapeAttr(track.id)}">Poner ahora</button>` : ""}
              <button class="btn btn-ghost btn-mini" type="button" data-radio-edit="${escapeAttr(track.id)}">Editar</button>
              ${track.status === "queued" ? `<button class="btn btn-danger btn-mini" type="button" data-radio-remove="${escapeAttr(track.id)}">Quitar</button>` : ""}
              <a class="btn btn-ghost btn-mini" href="${escapeAttr(track.youtube_url)}" target="_blank" rel="noreferrer">YouTube</a>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function onRadioListClick(event) {
    const playId = event.target.closest("[data-radio-play]")?.dataset.radioPlay;
    if (playId) {
      const track = radioTracks.find((item) => item.id === playId);
      if (track) void playRadioTrack(track);
      return;
    }
    const editId = event.target.closest("[data-radio-edit]")?.dataset.radioEdit;
    if (editId) {
      const track = radioTracks.find((item) => item.id === editId);
      if (track) openRadioEditor(track);
      return;
    }
    const removeId = event.target.closest("[data-radio-remove]")?.dataset.radioRemove;
    if (removeId) void removeRadioTrack(removeId);
  }

  function openRadioEditor(track) {
    radioEditingId = track.id;
    radioVerifiedVideoId = track.youtube_video_id;
    els.radioId.value = track.id;
    els.radioFormTitle.textContent = "Editar canción";
    els.radioLink.value = track.youtube_url;
    els.radioTitle.value = track.title;
    els.radioArtist.value = track.artist || "";
    els.radioDedication.value = track.dedication || "";
    els.radioCategory.value = track.category || "para_mi_cachetoncita";
    els.radioCover.value = track.cover_url || "";
    els.radioDedicationCount.textContent = String(els.radioDedication.value.length);
    els.radioLinkStatus.textContent = `ID verificado: ${track.youtube_video_id}`;
    els.radioCancel.classList.remove("hidden");
    els.radioStatus.textContent = track.status === "playing" ? "Esta canción está sonando ahora." : "";
    clearRadioError();
    updateRadioPreview();
    els.radioForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function resetRadioForm() {
    radioEditingId = null;
    radioVerifiedVideoId = "";
    els.radioId.value = "";
    els.radioFormTitle.textContent = "Agregar canción";
    els.radioForm.reset();
    els.radioDedicationCount.textContent = "0";
    els.radioLinkStatus.textContent = "Pegá el enlace y verificamos el ID antes de guardar.";
    els.radioCancel.classList.add("hidden");
    els.radioStatus.textContent = "";
    clearRadioError();
    updateRadioPreview();
  }

  function updateRadioPreview() {
    const cover = els.radioCover.value.trim() || (radioVerifiedVideoId ? `https://i.ytimg.com/vi/${radioVerifiedVideoId}/hqdefault.jpg` : "");
    els.radioPreviewTitle.textContent = els.radioTitle.value.trim() || "La próxima canción";
    els.radioPreviewArtist.textContent = els.radioArtist.value.trim() || "Artista";
    els.radioPreviewDedication.textContent =
      els.radioDedication.value.trim() || "La dedicatoria se va a ver acá.";
    if (cover) {
      els.radioPreviewCover.src = cover;
      els.radioPreviewCover.classList.remove("hidden");
    } else {
      els.radioPreviewCover.classList.add("hidden");
      els.radioPreviewCover.removeAttribute("src");
    }
  }

  async function verifyRadioLink() {
    clearRadioError();
    const videoId = parseYouTubeId(els.radioLink.value);
    if (!videoId) {
      return radioError("Ese enlace no parece un video de YouTube.");
    }
    els.radioVerify.disabled = true;
    els.radioLinkStatus.textContent = "Verificando en YouTube…";
    try {
      const response = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`
      );
      if (!response.ok) {
        els.radioLinkStatus.textContent = "No se pudo verificar.";
        return radioError("Ese video no existe, es privado o no permite inserción.");
      }
      const data = await response.json();
      radioVerifiedVideoId = videoId;
      if (!els.radioTitle.value.trim()) els.radioTitle.value = data.title || "";
      if (!els.radioArtist.value.trim()) els.radioArtist.value = data.author_name || "";
      if (!els.radioCover.value.trim() && data.thumbnail_url) els.radioCover.value = data.thumbnail_url;
      els.radioLinkStatus.textContent = `ID verificado: ${videoId}`;
      updateRadioPreview();
      showToast("Enlace verificado. Se puede insertar en la app.");
    } catch (error) {
      els.radioLinkStatus.textContent = "No se pudo verificar.";
      radioError(error?.message || "No pudimos verificar el enlace.");
    } finally {
      els.radioVerify.disabled = false;
    }
  }

  async function saveRadioTrack(playNow) {
    clearRadioError();
    const videoId = radioVerifiedVideoId || parseYouTubeId(els.radioLink.value);
    const title = els.radioTitle.value.trim();
    if (!videoId) return radioError("Verificá el enlace de YouTube primero.");
    if (!title) return radioError("La canción necesita un título.");

    const payload = {
      youtube_video_id: videoId,
      youtube_url: `https://www.youtube.com/watch?v=${videoId}`,
      title,
      artist: els.radioArtist.value.trim(),
      cover_url: els.radioCover.value.trim() || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      dedication: els.radioDedication.value.trim(),
      category: els.radioCategory.value,
      added_by_name: "Panel"
    };

    els.radioSave.disabled = true;
    els.radioPlayNow.disabled = true;
    try {
      let trackId = radioEditingId;
      if (radioEditingId) {
        const { error } = await supabase.from("radio_tracks").update(payload).eq("id", radioEditingId);
        if (error) {
          handleDataError(error, "No pudimos guardar la canción.");
          return;
        }
      } else {
        const { data, error } = await supabase
          .from("radio_tracks")
          .insert({ ...payload, status: "queued" })
          .select("id")
          .maybeSingle();
        if (error) {
          handleDataError(error, "No pudimos agregar la canción.");
          return;
        }
        trackId = data?.id || null;
      }

      if (playNow && trackId) {
        const saved = { ...payload, id: trackId };
        await playRadioTrack(saved, radioEditingId ? radioTracks.find((item) => item.id === trackId) : null);
      }

      resetRadioForm();
      await loadRadio();
      showToast(
        playNow
          ? "Canción guardada. La radio la pone al frente."
          : "Canción en la cola. La app la ve al instante."
      );
    } catch (error) {
      radioError(error?.message || "No pudimos guardar la canción.");
    } finally {
      els.radioSave.disabled = false;
      els.radioPlayNow.disabled = false;
    }
  }

  async function playRadioTrack(track) {
    if (!radioSession || radioSession.status !== "live") {
      showToast("La radio no está en vivo. La canción queda en la cola hasta que acepten la invitación.");
      return;
    }
    const now = new Date().toISOString();
    const { error: playingError } = await supabase
      .from("radio_tracks")
      .update({ status: "played", played_at: now, updated_at: now })
      .eq("status", "playing");
    if (playingError) {
      handleDataError(playingError, "No pudimos cambiar la canción.");
      return;
    }
    const { error: trackError } = await supabase
      .from("radio_tracks")
      .update({ status: "playing", played_at: null, updated_at: now })
      .eq("id", track.id);
    if (trackError) {
      handleDataError(trackError, "No pudimos poner la canción.");
      return;
    }
    const { error: sessionError } = await supabase
      .from("radio_session")
      .update({
        current_track_id: track.id,
        playback_started_at: now,
        is_paused: false,
        paused_at: null,
        position_ms: 0,
        updated_at: now
      })
      .eq("id", 1);
    if (sessionError) {
      handleDataError(sessionError, "No pudimos actualizar la radio.");
      return;
    }
    await loadRadio();
    showToast("La canción va al frente de la radio.");
  }

  async function removeRadioTrack(trackId) {
    if (!window.confirm("¿Quitar esta canción de la cola?")) return;
    const { error } = await supabase.from("radio_tracks").delete().eq("id", trackId);
    if (error) {
      handleDataError(error, "No pudimos quitar la canción.");
      return;
    }
    await loadRadio();
    showToast("Canción quitada de la cola.");
  }

  async function endRadioSession() {
    if (!window.confirm("¿Apagar la radio para los dos?")) return;
    const now = new Date().toISOString();
    const { error } = await supabase
      .from("radio_session")
      .update({
        status: "idle",
        invited_by: null,
        invited_user: null,
        invite_expires_at: null,
        current_track_id: null,
        playback_started_at: null,
        is_paused: false,
        paused_at: null,
        position_ms: 0,
        ended_at: now,
        updated_at: now
      })
      .eq("id", 1);
    if (error) {
      handleDataError(error, "No pudimos apagar la radio.");
      return;
    }
    await supabase
      .from("radio_tracks")
      .update({ status: "played", played_at: now, updated_at: now })
      .eq("status", "playing");
    await loadRadio();
    showToast("Radio apagada para los dos.");
  }

  function parseYouTubeId(input) {
    const raw = String(input || "").trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
    try {
      const url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
      const host = url.hostname.replace(/^www\./, "");
      if (host === "youtu.be") {
        const id = url.pathname.split("/").filter(Boolean)[0] || "";
        return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : "";
      }
      if (!host.endsWith("youtube.com") && !host.endsWith("youtube-nocookie.com")) return "";
      const fromQuery = url.searchParams.get("v");
      if (fromQuery && /^[A-Za-z0-9_-]{11}$/.test(fromQuery)) return fromQuery;
      const parts = url.pathname.split("/").filter(Boolean);
      const marker = parts.findIndex((part) => ["embed", "shorts", "live", "v"].includes(part));
      const candidate = marker >= 0 ? parts[marker + 1] || "" : "";
      return /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : "";
    } catch {
      return "";
    }
  }

  function radioError(message) {
    els.radioError.textContent = message;
    els.radioError.classList.remove("hidden");
  }

  function clearRadioError() {
    els.radioError.textContent = "";
    els.radioError.classList.add("hidden");
  }

  function handleDataError(error, fallback) {
    if (isMissingSchema(error)) {
      els.setupBanner.classList.remove("hidden");
      els.setupBannerText.textContent =
        "Aplicá supabase/secret_letters.sql y supabase/secret_letters_open_panel.sql en el SQL Editor.";
      showToast("Falta aplicar el esquema de cartas en Supabase.", true);
      return;
    }
    if (isPermissionError(error)) {
      els.setupBanner.classList.remove("hidden");
      els.setupBannerText.textContent =
        "El panel no tiene permisos: aplicá supabase/secret_letters_open_panel.sql en el SQL Editor.";
      showToast("Supabase rechazó la operación por permisos (RLS). Falta el script del panel abierto.", true);
      return;
    }
    showToast(fallback + " " + (error?.message || ""), true);
  }

  function isPermissionError(error) {
    const code = String(error?.code || "");
    const message = String(error?.message || "");
    return (
      code === "42501" ||
      /row-level security/i.test(message) ||
      /permission denied/i.test(message) ||
      /new row violates/i.test(message) ||
      /not authorized/i.test(message)
    );
  }

  function isMissingSchema(error) {
    const code = String(error?.code || "");
    const message = String(error?.message || "");
    return (
      code === "42P01" ||
      code === "PGRST205" ||
      /does not exist/i.test(message) ||
      /could not find the table/i.test(message) ||
      /relation .* does not exist/i.test(message)
    );
  }

  function showToast(message, isError = false) {
    els.toast.textContent = message;
    els.toast.classList.toggle("is-error", isError);
    els.toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("is-visible"), 4200);
  }

  function statusLabel(status) {
    return {
      draft: "Borrador",
      scheduled: "Programada",
      published: "Publicada",
      archived: "Archivada"
    }[status] || status || "Borrador";
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat("es-AR", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: AR_TZ
    }).format(date);
  }

  function toLocalInputValue(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return local.toISOString().slice(0, 16);
  }

  function newId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    // Fallback para contextos no seguros (file://, http sin localhost).
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
      const value = (Math.random() * 16) | 0;
      const digit = char === "x" ? value : (value & 0x3) | 0x8;
      return digit.toString(16);
    });
  }

  function shortId(id) {
    return String(id || "").slice(0, 8);
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function escapeAttr(value) {
    return escapeHtml(value).replaceAll("`", "&#96;");
  }
})();
