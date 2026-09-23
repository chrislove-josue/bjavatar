/**
 * bjavatar.js - Zimlet de gestion d'avatar pour Zimbra
 * Version : 1.0.0
 *
 * Fonctionnalités :
 * - Upload / modification de photo de profil
 * - Affichage automatique dans l'interface Zimbra
 * - Validation format (JPEG, PNG, GIF, WebP)
 * - Validation taille (max 2 Mo)
 * - Stockage via les propriétés utilisateur Zimbra
 */

/* ============================================================
   CONSTANTES DE CONFIGURATION
   ============================================================ */
var BjAvatar = {
    MAX_FILE_SIZE:    2 * 1024 * 1024,   // 2 Mo
    MAX_DIMENSION:    512,                // px (redimensionnement côté client)
    ALLOWED_TYPES:    ["image/jpeg", "image/png", "image/gif", "image/webp"],
    ALLOWED_EXT:      /\.(jpe?g|png|gif|webp)$/i,
    PROP_DATA:        "avatarData",       // propriété zimlet (base64)
    PROP_UPDATED:     "avatarUpdated",    // date de mise à jour
    ZIMLET_NAME:      "bjavatar"
};

/* ============================================================
   CLASSE PRINCIPALE DU ZIMLET
   ============================================================ */
function BjAvatarZimlet() {}
BjAvatarZimlet.prototype = new ZmZimletBase();
BjAvatarZimlet.prototype.constructor = BjAvatarZimlet;

/* ----------------------------------------------------------
   init() — point d'entrée appelé par le framework Zimbra
   ---------------------------------------------------------- */
BjAvatarZimlet.prototype.init = function () {
    this._avatarData = null;
    this._loadUserAvatar();

    // --- Signal au skin : le Zimlet est prêt ---
    // Le skin surveille window._bjav_zimletHandler (plus fiable que getZimletByName).
    window._bjav_zimletHandler = this;

    // Si le skin avait déjà enregistré un callback (image en file d'attente),
    // l'exécuter immédiatement.
    if (typeof window._bjav_onZimletReady === 'function') {
        try { window._bjav_onZimletReady(this); } catch (e) {}
    }
};

/* ----------------------------------------------------------
   panelItemClicked() — clic sur l'icône dans le panneau
   ---------------------------------------------------------- */
BjAvatarZimlet.prototype.panelItemClicked = function () {
    this._showAvatarDialog();
};

/* ============================================================
   CHARGEMENT & INJECTION DE L'AVATAR
   ============================================================ */

/**
 * Charge l'avatar depuis les propriétés utilisateur Zimbra,
 * puis l'injecte dans l'interface.
 */
BjAvatarZimlet.prototype._loadUserAvatar = function () {
    var self = this;
    try {
        var saved = this.getUserProperty(BjAvatar.PROP_DATA);
        if (saved && saved.length > 0) {
            self._avatarData = saved;
            self._injectAvatarIntoUI(saved);
        }
    } catch (e) {
        console.warn("[bjavatar] Erreur lors du chargement de l'avatar :", e);
    }
};

/**
 * Injecte ou met à jour l'avatar dans tous les points d'accroche
 * de l'interface Zimbra (barre supérieure, page de profil, etc.)
 */
BjAvatarZimlet.prototype._injectAvatarIntoUI = function (dataUrl) {
    var self = this;

    // --- 1. Icône de profil dans la barre supérieure ---
    BjAvatarZimlet._applyAvatarToSelector(
        ".ZmUserInfoButton img, " +
        ".ImgSkin_userInfo, " +
        "#ztb_userInfo .ZWidgetTitle img, " +
        ".ZmUserInfo-avatar img",
        dataUrl
    );

    // --- 2. Panneau de présence / carte de visite ---
    BjAvatarZimlet._applyAvatarToSelector(
        ".ImgContact, " +
        ".ZmContact-photo img, " +
        ".contactCard-photo img",
        dataUrl
    );

    // --- 3. Nœud personnalisé injecté dans la nav ---
    self._ensureNavAvatar(dataUrl);

    // Réinjecter après le chargement complet de la page (Zimbra chargement asynchrone)
    setTimeout(function () {
        self._injectAvatarIntoUI(dataUrl);
    }, 3000);
};

/**
 * Applique l'image à un ensemble de sélecteurs CSS.
 */
BjAvatarZimlet._applyAvatarToSelector = function (selector, dataUrl) {
    try {
        var elements = document.querySelectorAll(selector);
        for (var i = 0; i < elements.length; i++) {
            var el = elements[i];
            if (el.tagName === "IMG") {
                el.src = dataUrl;
                el.style.borderRadius = "50%";
                el.style.objectFit = "cover";
            } else {
                el.style.backgroundImage = "url(" + dataUrl + ")";
                el.style.backgroundSize = "cover";
                el.style.backgroundPosition = "center";
                el.style.borderRadius = "50%";
            }
        }
    } catch (e) {
        // Sélecteur inexistant dans cette version de Zimbra — ignorer
    }
};

/**
 * Crée ou met à jour un mini-avatar persistant dans la barre de navigation.
 */
BjAvatarZimlet.prototype._ensureNavAvatar = function (dataUrl) {
    var existing = document.getElementById("bjavatar-nav-bubble");

    if (!existing) {
        // Chercher un point d'ancrage adapté
        var anchor =
            document.querySelector(".ZmUserInfo") ||
            document.querySelector("#ztb_userInfo") ||
            document.querySelector(".ImgSkin_userInfo");

        if (!anchor) return;

        var bubble = document.createElement("span");
        bubble.id = "bjavatar-nav-bubble";
        bubble.title = "Mon avatar — cliquez pour modifier";
        bubble.style.cssText = [
            "display:inline-block",
            "width:32px",
            "height:32px",
            "border-radius:50%",
            "overflow:hidden",
            "cursor:pointer",
            "vertical-align:middle",
            "margin:0 6px",
            "border:2px solid rgba(255,255,255,0.6)",
            "box-shadow:0 1px 4px rgba(0,0,0,0.3)",
            "background-size:cover",
            "background-position:center",
            "transition:transform .15s ease,box-shadow .15s ease"
        ].join(";");

        var self = this;
        bubble.addEventListener("click", function () { self._showAvatarDialog(); });
        bubble.addEventListener("mouseover", function () {
            this.style.transform = "scale(1.12)";
            this.style.boxShadow = "0 2px 8px rgba(0,0,0,0.4)";
        });
        bubble.addEventListener("mouseout", function () {
            this.style.transform = "scale(1)";
            this.style.boxShadow = "0 1px 4px rgba(0,0,0,0.3)";
        });

        anchor.parentNode.insertBefore(bubble, anchor.nextSibling);
        existing = bubble;
    }

    existing.style.backgroundImage = "url(" + dataUrl + ")";
};

/* ============================================================
   DIALOGUE DE GESTION DE L'AVATAR
   ============================================================ */

BjAvatarZimlet.prototype._showAvatarDialog = function () {
    if (this._dialog) {
        this._dialog.popup();
        return;
    }

    var self  = this;
    var view  = this._buildDialogView();

    this._dialog = this._createDialog({
        title:   "Gérer mon avatar",
        view:    view,
        standardButtons: [DwtDialog.CANCEL_BUTTON]
    });

    this._dialog.popup();
    this._wireDialogEvents();
};

/**
 * Construit le DOM de la fenêtre de dialogue.
 */
BjAvatarZimlet.prototype._buildDialogView = function () {
    var container = document.createElement("div");
    container.className = "bjav-dialog";

    var currentSrc = this._avatarData || this._getDefaultAvatar();

    container.innerHTML = [
        '<div class="bjav-preview-zone">',
        '  <div class="bjav-avatar-ring">',
        '    <img id="bjav-preview-img" src="', currentSrc, '" alt="Aperçu avatar" />',
        '    <div class="bjav-overlay" id="bjav-overlay">',
        '      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">',
        '        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>',
        '        <circle cx="12" cy="13" r="4"/>',
        '      </svg>',
        '      <span>Changer</span>',
        '    </div>',
        '  </div>',
        '</div>',

        '<div class="bjav-meta" id="bjav-meta"></div>',
        '<div class="bjav-error" id="bjav-error" style="display:none"></div>',

        '<div class="bjav-dropzone" id="bjav-dropzone">',
        '  <input type="file" id="bjav-file-input" accept=".jpg,.jpeg,.png,.gif,.webp" style="display:none" />',
        '  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">',
        '    <polyline points="16 16 12 12 8 16"/>',
        '    <line x1="12" y1="12" x2="12" y2="21"/>',
        '    <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/>',
        '  </svg>',
        '  <p><strong>Glissez votre image ici</strong><br><small>ou cliquez pour parcourir</small></p>',
        '  <span class="bjav-hint">JPEG · PNG · GIF · WebP — 2 Mo max</span>',
        '</div>',

        '<div class="bjav-actions">',
        '  <button class="bjav-btn bjav-btn-primary" id="bjav-save-btn" disabled>',
        '    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>',
        '    Enregistrer',
        '  </button>',
        '  <button class="bjav-btn bjav-btn-danger" id="bjav-remove-btn"',
        (this._avatarData ? '' : ' disabled'), '>',
        '    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>',
        '    Supprimer',
        '  </button>',
        '</div>'
    ].join("");

    return container;
};

/**
 * Branche tous les événements du dialogue.
 */
BjAvatarZimlet.prototype._wireDialogEvents = function () {
    var self      = this;
    var fileInput = document.getElementById("bjav-file-input");
    var dropzone  = document.getElementById("bjav-dropzone");
    var overlay   = document.getElementById("bjav-overlay");
    var saveBtn   = document.getElementById("bjav-save-btn");
    var removeBtn = document.getElementById("bjav-remove-btn");

    // Clic sur la zone ou l'overlay → ouvre le sélecteur de fichier
    dropzone.addEventListener("click",  function () { fileInput.click(); });
    overlay.addEventListener("click",   function () { fileInput.click(); });

    // Sélection via le sélecteur de fichier
    fileInput.addEventListener("change", function () {
        if (this.files && this.files[0]) {
            self._handleFile(this.files[0]);
        }
    });

    // Drag & Drop
    dropzone.addEventListener("dragover", function (e) {
        e.preventDefault();
        this.classList.add("bjav-dragover");
    });
    dropzone.addEventListener("dragleave", function () {
        this.classList.remove("bjav-dragover");
    });
    dropzone.addEventListener("drop", function (e) {
        e.preventDefault();
        this.classList.remove("bjav-dragover");
        var file = e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) self._handleFile(file);
    });

    // Enregistrement
    saveBtn.addEventListener("click", function () { self._saveAvatar(); });

    // Suppression
    removeBtn.addEventListener("click", function () { self._removeAvatar(); });
};

/* ============================================================
   TRAITEMENT DU FICHIER IMAGE
   ============================================================ */

/**
 * Valide puis charge le fichier sélectionné.
 */
BjAvatarZimlet.prototype._handleFile = function (file) {
    var errorEl = document.getElementById("bjav-error");
    var metaEl  = document.getElementById("bjav-meta");

    // --- Validation type MIME ---
    if (BjAvatar.ALLOWED_TYPES.indexOf(file.type) === -1 &&
        !BjAvatar.ALLOWED_EXT.test(file.name)) {
        this._showError("Format non autorisé. Utilisez JPEG, PNG, GIF ou WebP.");
        return;
    }

    // --- Validation taille ---
    if (file.size > BjAvatar.MAX_FILE_SIZE) {
        this._showError("Fichier trop volumineux. Taille maximum : 2 Mo " +
            "(votre fichier : " + (file.size / 1048576).toFixed(1) + " Mo).");
        return;
    }

    errorEl.style.display = "none";

    var self = this;
    var reader = new FileReader();
    reader.onload = function (e) {
        self._resizeAndPreview(e.target.result, file);
    };
    reader.readAsDataURL(file);
};

/**
 * Redimensionne l'image côté client (max 512×512) pour économiser
 * l'espace de stockage dans les propriétés Zimbra.
 */
BjAvatarZimlet.prototype._resizeAndPreview = function (dataUrl, file) {
    var self    = this;
    var maxDim  = BjAvatar.MAX_DIMENSION;
    var img     = new Image();

    img.onload = function () {
        var w = img.width;
        var h = img.height;

        // Calcul des nouvelles dimensions en conservant le ratio
        if (w > maxDim || h > maxDim) {
            if (w > h) { h = Math.round(h * maxDim / w); w = maxDim; }
            else        { w = Math.round(w * maxDim / h); h = maxDim; }
        }

        var canvas = document.createElement("canvas");
        canvas.width  = w;
        canvas.height = h;
        var ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);

        var resized = canvas.toDataURL("image/jpeg", 0.88);
        self._pendingData = resized;

        // Mise à jour de l'aperçu
        document.getElementById("bjav-preview-img").src = resized;

        // Méta-infos
        var kb = Math.round(resized.length * 0.75 / 1024);
        document.getElementById("bjav-meta").textContent =
            file.name + " — " + w + "×" + h + " px — ~" + kb + " Ko";

        // Activation du bouton Enregistrer
        document.getElementById("bjav-save-btn").disabled = false;
    };

    img.onerror = function () {
        self._showError("Impossible de lire l'image. Vérifiez qu'il s'agit d'un fichier valide.");
    };

    img.src = dataUrl;
};

/* ============================================================
   PERSISTANCE
   ============================================================ */

/**
 * Enregistre l'avatar dans les propriétés utilisateur Zimbra.
 */
BjAvatarZimlet.prototype._saveAvatar = function () {
    if (!this._pendingData) return;

    var self    = this;
    var saveBtn = document.getElementById("bjav-save-btn");

    saveBtn.disabled    = true;
    saveBtn.textContent = "Enregistrement…";

    try {
        this.setUserProperty(BjAvatar.PROP_DATA,    this._pendingData);
        this.setUserProperty(BjAvatar.PROP_UPDATED, new Date().toISOString());
        this.saveUserProperties(function () {
            self._avatarData  = self._pendingData;
            self._pendingData = null;
            self._injectAvatarIntoUI(self._avatarData);

            // Notifier le skin pour mettre à jour #z_userName immédiatement
            if (typeof bjav_refreshSkinAvatar === 'function') {
                bjav_refreshSkinAvatar(self._avatarData);
            }

            // Réinitialise le bouton
            saveBtn.innerHTML =
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
                '<path d="M20 6L9 17l-5-5"/></svg> Enregistré !';
            saveBtn.classList.add("bjav-btn-success");

            // Active le bouton Supprimer
            var removeBtn = document.getElementById("bjav-remove-btn");
            if (removeBtn) removeBtn.disabled = false;

            setTimeout(function () {
                saveBtn.innerHTML =
                    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
                    '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>' +
                    '<polyline points="17 21 17 13 7 13 7 21"/>' +
                    '<polyline points="7 3 7 8 15 8"/></svg> Enregistrer';
                saveBtn.classList.remove("bjav-btn-success");
                saveBtn.disabled = false;
            }, 2500);
        });
    } catch (e) {
        this._showError("Erreur lors de la sauvegarde : " + e.message);
        saveBtn.disabled    = false;
        saveBtn.textContent = "Enregistrer";
    }
};

/**
 * Supprime l'avatar et réinitialise l'interface.
 */
BjAvatarZimlet.prototype._removeAvatar = function () {
    var self = this;
    try {
        this.setUserProperty(BjAvatar.PROP_DATA,    "");
        this.setUserProperty(BjAvatar.PROP_UPDATED, "");
        this.saveUserProperties(function () {
            self._avatarData  = null;
            self._pendingData = null;

            var def = self._getDefaultAvatar();
            document.getElementById("bjav-preview-img").src = def;
            document.getElementById("bjav-meta").textContent = "";

            document.getElementById("bjav-save-btn").disabled   = true;
            document.getElementById("bjav-remove-btn").disabled = true;

            // Notifier le skin pour revenir aux initiales
            if (typeof bjav_refreshSkinAvatar === 'function') {
                bjav_refreshSkinAvatar(def);
            }

            // Retirer la bulle de navigation
            var bubble = document.getElementById("bjavatar-nav-bubble");
            if (bubble) bubble.style.backgroundImage = "url(" + def + ")";
        });
    } catch (e) {
        this._showError("Erreur lors de la suppression : " + e.message);
    }
};

/* ============================================================
   UTILITAIRES
   ============================================================ */

BjAvatarZimlet.prototype._showError = function (msg) {
    var el = document.getElementById("bjav-error");
    if (el) {
        el.textContent = "⚠ " + msg;
        el.style.display = "block";
    }
};

/**
 * Génère un avatar SVG par défaut avec les initiales de l'utilisateur.
 */
BjAvatarZimlet.prototype._getDefaultAvatar = function () {
    var initials = "?";
    try {
        var account = appCtxt.getActiveAccount();
        if (account) {
            var name = account.getDisplayName() || account.getName() || "";
            var parts = name.trim().split(/\s+/);
            if (parts.length >= 2) {
                initials = (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
            } else if (parts[0]) {
                initials = parts[0].slice(0, 2).toUpperCase();
            }
        }
    } catch (e) { /* pas de contexte */ }

    var svg = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">',
        '<defs>',
        '<linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">',
        '<stop offset="0%" stop-color="#4f8ef7"/>',
        '<stop offset="100%" stop-color="#2563eb"/>',
        '</linearGradient>',
        '</defs>',
        '<circle cx="50" cy="50" r="50" fill="url(#g)"/>',
        '<text x="50" y="50" font-family="sans-serif" font-size="36" font-weight="bold" ',
        'fill="white" text-anchor="middle" dominant-baseline="central">',
        initials,
        '</text>',
        '</svg>'
    ].join("");

    return "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svg)));
};
