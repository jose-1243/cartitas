/* Panel privado de cartas secretas · sin build step, Supabase JS CDN. */
(() => {
  "use strict";

  const config = window.CACHETONCITA_CONFIG || {};
  const $ = (selector) => document.querySelector(selector);
  const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
  const MAX_AUDIO_BYTES = 24 * 1024 * 1024;
  const AR_TZ = "America/Argentina/Buenos_Aires";

  let supabase = null;
  let currentUser = null;
  let letters = [];
  let readCounts = new Map();
  let devices = [];
  let editingId = null;
  let currentLetter = null;
  let signedUrlCache = new Map();
  let previewObjectUrls = [];
  let removeExistingImage = false;
  let removeExistingAudio = false;
  let toastTimer = null;
  let loadingSession = false;

  const els = {};

  document.addEventListener("DOMContentLoaded", init);

  async function init() {
    cacheElements();
    bindEvents();
    updateContentCount();
    updateScheduleVisibility();
    updatePreview();

    if (!config.supabaseUrl || !config.supabaseKey || config.supabaseUrl.includes("TU-PROYECTO")) {
      showLogin();
      setLoginError("Falta configurar web/config.js con la URL y la publishable key de Supabase.");
      return;
    }

    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      showLogin();
      setLoginError("No se pudo cargar el cliente de Supabase. Revisá tu conexión y recargá la página.");
      return;
    }

    supabase = window.supabase.createClient(config.supabaseUrl, config.supabaseKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });

    const { data, error } = await supabase.auth.getSession();
    if (error) {
      showLogin();
      setLoginError("No pudimos leer la sesión: " + error.message);
      return;
    }
    await handleSession(data.session);

    supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        currentUser = null;
        showLogin();
        return;
      }
      if (session?.user && session.user.id !== currentUser?.id) {
        void handleSession(session);
      }
    });
  }

  function cacheElements() {
    els.viewLogin = $("#view-login");
    els.viewApp = $("#view-app");
    els.loginForm = $("#login-form");
    els.loginEmail = $("#login-email");
    els.loginPassword = $("#login-password");
    els.loginSubmit = $("#login-submit");
    els.loginError = $("#login-error");
    els.adminEmail = $("#admin-email");
    els.signoutBtn = $("#signout-btn");
    els.setupBanner = $("#setup-banner");
    els.setupBannerText = $("#setup-banner-text");
    els.tabs = document.querySelectorAll(".tab");
    els.tabLetters = $("#tab-letters");
    els.tabEditor = $("#tab-editor");
    els.tabDevices = $("#tab-devices");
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
    els.retryNotification = $("#retry-notification");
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
    els.attemptsCard = $("#attempts-card");
    els.attemptsList = $("#attempts-list");
    els.devicesList = $("#devices-list");
    els.devicesEmpty = $("#devices-empty");
    els.refreshDevices = $("#refresh-devices");
    els.toast = $("#toast");
  }

  function bindEvents() {
    els.loginForm.addEventListener("submit", onLogin);
    els.signoutBtn.addEventListener("click", onSignOut);
    els.tabs.forEach((tab) => tab.addEventListener("click", () => switchTab(tab.dataset.tab)));
    els.refreshLetters.addEventListener("click", () => void loadLetters());
    els.processDueBtn.addEventListener("click", () => void processDueLetters());
    els.refreshDevices.addEventListener("click", () => void loadDevices());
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
    els.retryNotification.addEventListener("click", () => void sendNotification(editingId, true));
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
    els.attemptsList.addEventListener("click", (event) => {
      if (event.target.closest("[data-retry]")) void sendNotification(editingId, true);
    });
  }

  // ---------------------------------------------------------
  // Sesión y autorización
  // ---------------------------------------------------------
  async function onLogin(event) {
    event.preventDefault();
    setLoginError("");
    els.loginSubmit.disabled = true;
    els.loginSubmit.textContent = "Entrando...";
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: els.loginEmail.value.trim(),
        password: els.loginPassword.value
      });
      if (error) {
        setLoginError(traducirAuthError(error.message));
        return;
      }
      const { data } = await supabase.auth.getSession();
      await handleSession(data.session);
    } catch (error) {
      setLoginError("No pudimos iniciar sesión: " + (error?.message || error));
    } finally {
      els.loginSubmit.disabled = false;
      els.loginSubmit.textContent = "Entrar";
    }
  }

  async function onSignOut() {
    await supabase.auth.signOut();
    currentUser = null;
    letters = [];
    devices = [];
    showLogin();
  }

  async function handleSession(session) {
    if (loadingSession) return;
    if (!session?.user) {
      currentUser = null;
      showLogin();
      return;
    }
    if (currentUser?.id === session.user.id && !els.viewApp.classList.contains("hidden")) {
      return;
    }

    loadingSession = true;
    try {
      const { data: admin, error } = await supabase
        .from("admin_users")
        .select("user_id,email,is_active")
        .eq("user_id", session.user.id)
        .maybeSingle();

      if (error) {
        await supabase.auth.signOut();
        currentUser = null;
        showLogin();
        if (isMissingSchema(error)) {
          setLoginError("Falta aplicar supabase/secret_letters.sql en Supabase. Después agregá tu usuario a admin_users.");
        } else {
          setLoginError("No pudimos verificar tu acceso de administradora: " + error.message);
        }
        return;
      }

      if (!admin || !admin.is_active) {
        await supabase.auth.signOut();
        currentUser = null;
        showLogin();
        setLoginError("Tu usuario no está autorizado. Agregá tu UUID a public.admin_users.");
        return;
      }

      currentUser = session.user;
      els.adminEmail.textContent = admin.email || session.user.email || "";
      els.loginPassword.value = "";
      showApp();
      await loadAll();
    } finally {
      loadingSession = false;
    }
  }

  function showLogin() {
    els.viewLogin.classList.remove("hidden");
    els.viewApp.classList.add("hidden");
    els.loginError.classList.add("hidden");
    els.loginError.textContent = "";
  }

  function showApp() {
    els.viewLogin.classList.add("hidden");
    els.viewApp.classList.remove("hidden");
  }

  function setLoginError(message) {
    els.loginError.textContent = message;
    els.loginError.classList.toggle("hidden", !message);
  }

  function traducirAuthError(message) {
    const text = String(message || "");
    if (/invalid login credentials/i.test(text)) return "Correo o contraseña incorrectos.";
    if (/email not confirmed/i.test(text)) return "El correo todavía no está confirmado.";
    if (/too many requests/i.test(text)) return "Demasiados intentos. Esperá un momento.";
    return text || "No pudimos iniciar sesión.";
  }

  // ---------------------------------------------------------
  // Navegación
  // ---------------------------------------------------------
  function switchTab(name) {
    els.tabs.forEach((tab) => tab.classList.toggle("is-active", tab.dataset.tab === name));
    els.tabLetters.classList.toggle("hidden", name !== "letters");
    els.tabEditor.classList.toggle("hidden", name !== "editor");
    els.tabDevices.classList.toggle("hidden", name !== "devices");
    if (name === "letters") void loadLetters();
    if (name === "devices") void loadDevices();
  }

  async function loadAll() {
    await Promise.all([loadLetters(), loadDevices()]);
  }

  // ---------------------------------------------------------
  // Cartas
  // ---------------------------------------------------------
  async function loadLetters() {
    const { data, error } = await supabase
      .from("secret_letters")
      .select(
        "id,notification_title,subject,content,image_path,audio_path,status," +
          "created_at,updated_at,published_at,scheduled_at,notification_status," +
          "notification_sent_at,notification_error,recipient_id,created_by"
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
    const notif = letter.notification_status || "pending";
    const reads = readCounts.get(letter.id) || 0;
    const date = letter.published_at || letter.scheduled_at || letter.created_at;
    return `
      <article class="letter-card is-${escapeAttr(status)}" data-letter-id="${escapeAttr(letter.id)}" tabindex="0">
        <div class="row">
          <span class="badge badge-${escapeAttr(status)}">${escapeHtml(statusLabel(status))}</span>
          <span class="badge badge-${escapeAttr(notif)}">${escapeHtml(notificationLabel(notif))}</span>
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
    els.retryNotification.classList.toggle("hidden", !letter || letter.notification_status === "sent");
    els.editorStatus.textContent = letter
      ? `Creada ${formatDate(letter.created_at)} · Notificación: ${notificationLabel(letter.notification_status)}` +
        (letter.notification_error ? ` · ${letter.notification_error}` : "")
      : "Se va a guardar como borrador hasta que la publiques.";
    els.attemptsCard.classList.toggle("hidden", !letter);
    if (letter) void loadAttempts(letter.id);
    else els.attemptsList.innerHTML = "";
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

  async function saveLetter(publishNow) {
    if (!currentUser) return;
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

    const id = editingId || crypto.randomUUID();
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
        if (currentLetter?.status !== "published") {
          payload.notification_status = "pending";
          payload.notification_error = null;
          payload.notification_sent_at = null;
        }
      } else if (status === "scheduled") {
        payload.published_at = null;
        payload.notification_status = "pending";
        payload.notification_error = null;
        payload.notification_sent_at = null;
      } else if (status === "draft") {
        payload.published_at = null;
        payload.notification_status = "pending";
        payload.notification_error = null;
        payload.notification_sent_at = null;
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
      els.retryNotification.classList.toggle("hidden", currentLetter.notification_status === "sent");
      els.fieldImage.value = "";
      els.fieldAudio.value = "";
      await refreshMediaPreview();
      await loadLetters();
      await loadAttempts(editingId);
      showToast("Carta guardada.");
      updatePreview();

      if (publishNow) {
        await sendNotification(editingId, false);
      } else {
        els.editorStatus.textContent =
          `Guardada ${formatDate(new Date().toISOString())} · Notificación: ` +
          notificationLabel(currentLetter.notification_status);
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
    const fnName = config.sendFunctionName || "send-letter-notification";
    try {
      const { data, error } = await supabase.functions.invoke(fnName, {
        body: { mode: "process_due" }
      });
      if (error) {
        const detail = await readFunctionError(error);
        showToast(`No se pudieron revisar las programadas: ${detail}`, true);
        return;
      }
      const processed = Array.isArray(data?.processed) ? data.processed : [];
      if (!processed.length) {
        showToast("No hay cartas programadas vencidas por ahora.");
      } else {
        const sent = processed.filter((p) => p.status === "sent").length;
        showToast(`Se procesaron ${processed.length} carta(s) programada(s) (${sent} notificada(s)).`);
      }
      await loadLetters();
    } catch (error) {
      showToast("Error revisando cartas programadas: " + (error?.message || error), true);
    } finally {
      els.processDueBtn.disabled = false;
    }
  }

  async function sendNotification(letterId, manualRetry) {
    if (!letterId) return;
    els.retryNotification.disabled = true;
    const fnName = config.sendFunctionName || "send-letter-notification";
    try {
      const { data, error } = await supabase.functions.invoke(fnName, {
        body: { letter_id: letterId }
      });

      if (error) {
        const detail = await readFunctionError(error);
        showToast(
          `No se pudo enviar la notificación: ${detail}. Revisá que la Edge Function "${fnName}" esté desplegada.`,
          true
        );
        return;
      }

      const status = data?.status || data?.result?.status || "ok";
      if (status === "sent" || status === "already_sent") {
        showToast(status === "already_sent" ? "La carta ya estaba notificada." : "Notificación enviada.");
      } else if (status === "in_progress") {
        showToast("Ya hay un envío en curso. Esperá unos segundos.");
      } else if (status === "failed") {
        showToast("El envío falló: " + (data?.error || "revisá el historial."), true);
      } else if (status === "no_recipients") {
        showToast("No hay dispositivos aprobados con token FCM. Aprobá un dispositivo primero.", true);
      } else if (status === "skipped") {
        showToast("La carta no está publicada; no se envió notificación.");
      } else {
        showToast("Respuesta de la función: " + status);
      }
    } catch (error) {
      showToast("No pudimos llamar a la Edge Function: " + (error?.message || error), true);
    } finally {
      els.retryNotification.disabled = false;
      await loadLetters();
      if (editingId) {
        const fresh = letters.find((item) => item.id === editingId);
        if (fresh) currentLetter = fresh;
        await loadAttempts(editingId);
        if (fresh) {
          els.editorStatus.textContent =
            `Notificación: ${notificationLabel(fresh.notification_status)}` +
            (fresh.notification_error ? ` · ${fresh.notification_error}` : "");
          els.retryNotification.classList.toggle("hidden", fresh.notification_status === "sent");
        }
      }
      if (manualRetry) showToast("Estado actualizado.");
    }
  }

  async function readFunctionError(error) {
    try {
      if (error.context && typeof error.context.json === "function") {
        const body = await error.context.json();
        return body.error || body.message || error.message;
      }
      if (error.context && typeof error.context.text === "function") {
        const text = await error.context.text();
        return text || error.message;
      }
    } catch (_) {
      // Ignorar y usar el mensaje genérico.
    }
    return error.message || "error desconocido";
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

  async function loadAttempts(letterId) {
    const { data, error } = await supabase
      .from("secret_letter_attempts")
      .select("id,attempt_number,status,fcm_message_id,error_code,error_message,created_at,finished_at")
      .eq("letter_id", letterId)
      .order("created_at", { ascending: false });
    if (error) {
      if (!isMissingSchema(error)) {
        els.attemptsList.innerHTML = `<p class="tiny muted">No pudimos cargar el historial: ${escapeHtml(error.message)}</p>`;
      }
      return;
    }
    if (!data?.length) {
      els.attemptsList.innerHTML = `<p class="tiny muted">Todavía no hay intentos de notificación.</p>`;
      return;
    }
    els.attemptsList.innerHTML = data.map(attemptRowHtml).join("");
  }

  function attemptRowHtml(attempt) {
    return `
      <div class="attempt-row">
        <div class="attempt-head">
          <span class="badge badge-${escapeAttr(attempt.status)}">${escapeHtml(notificationLabel(attempt.status))}</span>
          <span class="tiny muted">Intento ${escapeHtml(String(attempt.attempt_number))} · ${escapeHtml(formatDate(attempt.created_at))}</span>
        </div>
        ${attempt.fcm_message_id ? `<div class="tiny muted">FCM: ${escapeHtml(attempt.fcm_message_id)}</div>` : ""}
        ${attempt.error_message ? `<div class="error">${escapeHtml(attempt.error_message)}</div>` : ""}
        ${attempt.status === "failed" ? `<button class="btn btn-ghost btn-mini" type="button" data-retry>Reintentar</button>` : ""}
      </div>
    `;
  }

  // ---------------------------------------------------------
  // Dispositivos
  // ---------------------------------------------------------
  async function loadDevices() {
    const { data, error } = await supabase
      .from("recipient_devices")
      .select("id,user_id,device_name,platform,fcm_token,approved,last_seen_at,created_at")
      .order("created_at", { ascending: false });
    if (error) {
      handleDataError(error, "No pudimos cargar los dispositivos.");
      devices = [];
      renderDevices();
      return;
    }
    devices = data || [];
    renderDevices();
    if (editingId) buildRecipientOptions(els.fieldRecipient.value);
  }

  function renderDevices() {
    els.devicesEmpty.classList.toggle("hidden", devices.length > 0);
    els.devicesList.innerHTML = devices.map(deviceCardHtml).join("");
  }

  function deviceCardHtml(device) {
    const approved = Boolean(device.approved);
    return `
      <article class="device-card">
        <div class="row">
          <span class="badge ${approved ? "badge-sent" : "badge-failed"}">${approved ? "Aprobado" : "Pendiente"}</span>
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
        </div>
      </article>
    `;
  }

  async function onDeviceListClick(event) {
    const button = event.target.closest("[data-device-id]");
    if (!button) return;
    button.disabled = true;
    const approved = button.dataset.approved === "true";
    const { error } = await supabase.rpc("approve_recipient_device", {
      p_device_id: button.dataset.deviceId,
      p_approved: approved
    });
    button.disabled = false;
    if (error) {
      handleDataError(error, "No pudimos actualizar el dispositivo.");
      return;
    }
    showToast(approved ? "Dispositivo aprobado." : "Dispositivo revocado.");
    await loadDevices();
  }

  // ---------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------
  function setEditorBusy(busy, label) {
    els.saveLetter.disabled = busy;
    els.publishNow.disabled = busy;
    els.deleteLetter.disabled = busy;
    els.retryNotification.disabled = busy;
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

  function handleDataError(error, fallback) {
    if (isMissingSchema(error)) {
      els.setupBanner.classList.remove("hidden");
      els.setupBannerText.textContent =
        "Aplicá supabase/secret_letters.sql en el SQL Editor y agregá tu usuario a admin_users.";
      showToast("Falta aplicar el esquema de cartas en Supabase.", true);
      return;
    }
    showToast(fallback + " " + (error?.message || ""), true);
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

  function notificationLabel(status) {
    return {
      pending: "Sin enviar",
      sending: "Enviando",
      sent: "Enviada",
      failed: "Falló",
      skipped: "Omitida"
    }[status] || status || "Sin enviar";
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
