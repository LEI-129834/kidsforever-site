/**
 * AKIDS — Associação Klub Infância, Desporto e Sabedoria
 * Motor Principal Frontend, Segurança de Interface & Consentimento RGPD (v2.0)
 */
(function () {
    'use strict';

    const CONSENT_STORAGE_KEY = 'akids_cookie_consent_v2';
    const LEGACY_CONSENT_KEY = 'akids_cookie_consent_v1';
    const CONSENT_VERSION = '2.0';

    /* ======================================================================
       Utilitários Seguros de Criação de DOM (Prevenção de DOM XSS)
       ====================================================================== */
    function el(tag, attrs, children) {
        const node = document.createElement(tag);
        if (attrs) {
            Object.entries(attrs).forEach(([key, val]) => {
                if (val === null || val === undefined || val === false) return;
                if (key === 'className') {
                    node.className = val;
                } else if (key === 'text') {
                    node.textContent = val;
                } else if (key.startsWith('on') && typeof val === 'function') {
                    node.addEventListener(key.slice(2).toLowerCase(), val);
                } else if (val === true) {
                    node.setAttribute(key, '');
                } else {
                    node.setAttribute(key, String(val));
                }
            });
        }
        if (Array.isArray(children)) {
            children.forEach(child => {
                if (typeof child === 'string') {
                    node.appendChild(document.createTextNode(child));
                } else if (child instanceof Node) {
                    node.appendChild(child);
                }
            });
        }
        return node;
    }

    /* ======================================================================
       1. Toast Informativo & Proteção de Fotografias de Menores
       ====================================================================== */
    let toastEl = null;
    let toastTimer = null;

    function showToast(message) {
        if (!toastEl) {
            toastEl = el('div', {
                className: 'akids-toast',
                role: 'status',
                'aria-live': 'polite'
            });
            document.body.appendChild(toastEl);
        }
        toastEl.textContent = message;
        toastEl.classList.add('is-shown');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toastEl.classList.remove('is-shown');
        }, 3400);
    }

    function initMinorPhotoProtection() {
        document.addEventListener('contextmenu', (event) => {
            const target = event.target;
            if (target && target.closest && target.closest('.protected-photo, .lightbox-img')) {
                event.preventDefault();
                showToast('Proteção de Menores: a transferência direta de fotografias encontra-se desativada.');
            }
        });

        document.addEventListener('dragstart', (event) => {
            const target = event.target;
            if (target && target.closest && target.closest('.protected-photo, .lightbox-img')) {
                event.preventDefault();
            }
        });
    }

    /* ======================================================================
       2. Navbar Inteligente & Animações de Scroll
       ====================================================================== */
    function initNavbarAndReveal() {
        const navbar = document.querySelector('.site-navbar');
        if (navbar) {
            const onScroll = () => {
                navbar.classList.toggle('is-scrolled', window.scrollY > 16);
            };
            window.addEventListener('scroll', onScroll, { passive: true });
            onScroll();
        }

        const revealItems = document.querySelectorAll('.reveal');
        if (!revealItems.length) return;

        if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            const observer = new IntersectionObserver((entries, obs) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('is-visible');
                        obs.unobserve(entry.target);
                    }
                });
            }, { threshold: 0.1, rootMargin: '0px 0px -30px 0px' });

            revealItems.forEach(item => observer.observe(item));
        } else {
            revealItems.forEach(item => item.classList.add('is-visible'));
        }
    }

    /* ======================================================================
       3. Motor de Horário em Tempo Real (Fuso Horário Europe/Lisbon)
       ====================================================================== */
    function getLisbonTimeParts() {
        try {
            const formatter = new Intl.DateTimeFormat('en-GB', {
                timeZone: 'Europe/Lisbon',
                weekday: 'short',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false
            });
            const parts = formatter.formatToParts(new Date());
            const map = {};
            parts.forEach(p => { map[p.type] = p.value; });
            const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
            return {
                day: dayMap[map.weekday] ?? new Date().getDay(),
                hours: parseInt(map.hour, 10),
                minutes: parseInt(map.minute, 10)
            };
        } catch (_) {
            const now = new Date();
            return { day: now.getDay(), hours: now.getHours(), minutes: now.getMinutes() };
        }
    }

    function initOpeningHours() {
        const { day, hours, minutes } = getLisbonTimeParts();
        const currentMinutes = (hours * 60) + minutes;
        const openMinutes = (7 * 60) + 30;   // 07:30
        const closeMinutes = (18 * 60) + 30; // 18:30

        const isWeekday = day >= 1 && day <= 5;
        const isOpen = isWeekday && currentMinutes >= openMinutes && currentMinutes < closeMinutes;

        // Atualizar indicadores na Topbar em todas as páginas
        document.querySelectorAll('[data-open-status]').forEach(container => {
            container.textContent = '';
            const dot = el('span', { className: `status-dot ${isOpen ? 'is-open' : 'is-closed'}` });
            const label = el('span', {
                text: isOpen ? 'Aberto agora (07h30–18h30)' : 'Encerrado de momento (Seg–Sex 07h30–18h30)'
            });
            container.appendChild(dot);
            container.appendChild(label);
        });

        // Atualizar badge detalhado na página de Serviços
        const scheduleBadge = document.getElementById('estado-funcionamento');
        if (scheduleBadge) {
            if (isOpen) {
                scheduleBadge.textContent = 'Aberto Agora • Até às 18h30';
                scheduleBadge.className = 'badge bg-success rounded-pill px-3 py-2';
            } else if (isWeekday && currentMinutes < openMinutes) {
                scheduleBadge.textContent = 'Encerrado • Abre hoje às 07h30';
                scheduleBadge.className = 'badge bg-warning text-dark rounded-pill px-3 py-2';
            } else {
                scheduleBadge.textContent = 'Encerrado • Abre 2.ª a 6.ª às 07h30';
                scheduleBadge.className = 'badge bg-danger rounded-pill px-3 py-2';
            }
        }

        // Destacar linha do dia atual na tabela de horários
        document.querySelectorAll('[data-day]').forEach(row => {
            if (parseInt(row.getAttribute('data-day'), 10) === day) {
                row.classList.add('is-today');
            }
        });
    }

    /* ======================================================================
       4. Lightbox Acessível de Ecrã Inteiro
       ====================================================================== */
    let lightboxOverlay = null;
    let lightboxImg = null;
    let lightboxCaption = null;
    let currentAlbumList = [];
    let currentPhotoIndex = 0;

    function ensureLightbox() {
        if (lightboxOverlay) return;

        lightboxImg = el('img', {
            className: 'lightbox-img',
            alt: 'Fotografia ampliada da galeria AKIDS',
            draggable: 'false'
        });
        lightboxCaption = el('div', { className: 'lightbox-caption' });

        const btnClose = el('button', {
            type: 'button',
            className: 'lightbox-close',
            'aria-label': 'Fechar visualização',
            onClick: closeLightbox
        }, [el('i', { className: 'fas fa-times' })]);

        const btnPrev = el('button', {
            type: 'button',
            className: 'lightbox-nav lightbox-prev',
            'aria-label': 'Fotografia anterior',
            onClick: () => stepLightbox(-1)
        }, [el('i', { className: 'fas fa-chevron-left' })]);

        const btnNext = el('button', {
            type: 'button',
            className: 'lightbox-nav lightbox-next',
            'aria-label': 'Fotografia seguinte',
            onClick: () => stepLightbox(1)
        }, [el('i', { className: 'fas fa-chevron-right' })]);

        lightboxOverlay = el('div', {
            className: 'akids-lightbox',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': 'Visualizador de fotografias',
            onClick: (e) => {
                if (e.target === lightboxOverlay) closeLightbox();
            }
        }, [btnClose, btnPrev, lightboxImg, btnNext, lightboxCaption]);

        document.body.appendChild(lightboxOverlay);

        document.addEventListener('keydown', (e) => {
            if (!lightboxOverlay.classList.contains('is-open')) return;
            if (e.key === 'Escape') {
                e.stopPropagation();
                closeLightbox();
            } else if (e.key === 'ArrowLeft') {
                stepLightbox(-1);
            } else if (e.key === 'ArrowRight') {
                stepLightbox(1);
            }
        });
    }

    function openLightbox(items, index) {
        if (!items || !items.length) return;
        ensureLightbox();
        currentAlbumList = items;
        currentPhotoIndex = index;
        renderLightboxSlide();
        lightboxOverlay.classList.add('is-open');
    }

    function closeLightbox() {
        if (lightboxOverlay) {
            lightboxOverlay.classList.remove('is-open');
        }
    }

    function stepLightbox(delta) {
        if (!currentAlbumList.length) return;
        currentPhotoIndex = (currentPhotoIndex + delta + currentAlbumList.length) % currentAlbumList.length;
        renderLightboxSlide();
    }

    function renderLightboxSlide() {
        const item = currentAlbumList[currentPhotoIndex];
        if (!item) return;
        lightboxImg.src = item.src;
        lightboxImg.alt = item.label || 'Fotografia AKIDS';
        lightboxCaption.textContent = `${item.label || 'Galeria AKIDS'} (${currentPhotoIndex + 1} / ${currentAlbumList.length})`;
    }

    /* ======================================================================
       5. Carrossel do Hero (index.html) & Álbuns Lazy (galeria.html)
       ====================================================================== */
    function shuffleArray(list) {
        const arr = [...list];
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    function initHeroCarousel() {
        const track = document.getElementById('galleryTrack');
        if (!track) return;

        const collections = [
            { path: 'images/verao2026/', prefix: 'verao2026', count: 58, label: 'Férias de Verão 2026' },
            { path: 'images/pascoa2026/', prefix: 'pascoa', count: 27, label: 'Páscoa 2026' },
            { path: 'images/natal2025/', prefix: 'natal', count: 39, label: 'Natal 2025' },
            { path: 'images/verao2025/', prefix: 'verao', count: 51, label: 'Verão 2025' }
        ];

        const allPhotos = [];
        collections.forEach(col => {
            for (let i = 1; i <= col.count; i++) {
                allPhotos.push({
                    thumbSrc: `${col.path}thumbs/${col.prefix} (${i}).webp`,
                    fullSrc: `${col.path}${col.prefix} (${i}).webp`,
                    label: col.label
                });
            }
        });

        const selected = shuffleArray(allPhotos).slice(0, 18);
        const loadedItems = [];

        selected.forEach((photo) => {
            const entry = { src: photo.fullSrc, label: photo.label };
            loadedItems.push(entry);

            const img = el('img', {
                src: photo.thumbSrc,
                alt: `${photo.label} — Atividade AKIDS`,
                className: 'hero-gallery-img protected-photo',
                width: '175',
                height: '175',
                loading: 'lazy',
                decoding: 'async',
                draggable: 'false'
            });

            img.addEventListener('click', () => {
                const idx = loadedItems.indexOf(entry);
                if (idx !== -1) openLightbox(loadedItems, idx);
            });

            img.addEventListener('error', () => {
                const step = img.getAttribute('data-fallback-step') || '0';
                if (step === '0') {
                    // Se a miniatura ainda não existir, tenta a foto WebP completa
                    img.setAttribute('data-fallback-step', '1');
                    img.src = entry.src;
                    return;
                }
                if (step === '1' && entry.src.endsWith('.webp')) {
                    // Fallback secundário para .jpg
                    img.setAttribute('data-fallback-step', '2');
                    entry.src = entry.src.replace(/\.webp$/, '.jpg');
                    img.src = entry.src;
                    return;
                }
                const idx = loadedItems.indexOf(entry);
                if (idx !== -1) loadedItems.splice(idx, 1);
                img.remove();
            });

            track.appendChild(img);
        });

        const btnLeft = document.getElementById('scrollLeft');
        const btnRight = document.getElementById('scrollRight');
        const scrollStep = 360;

        if (btnLeft) {
            btnLeft.addEventListener('click', () => {
                track.scrollBy({ left: -scrollStep, behavior: 'smooth' });
            });
        }
        if (btnRight) {
            btnRight.addEventListener('click', () => {
                track.scrollBy({ left: scrollStep, behavior: 'smooth' });
            });
        }
    }

    function initAlbumModals() {
        const modals = document.querySelectorAll('[data-album-prefix]');
        if (!modals.length) return;

        modals.forEach(modalEl => {
            let populated = false;
            modalEl.addEventListener('show.bs.modal', () => {
                if (populated) return;
                populated = true;

                const prefix = modalEl.getAttribute('data-album-prefix');
                const count = parseInt(modalEl.getAttribute('data-album-count'), 10) || 0;
                const label = modalEl.getAttribute('data-album-label') || 'Álbum AKIDS';
                const grid = modalEl.querySelector('.album-photo-grid');
                if (!grid || !prefix || count <= 0) return;

                const items = [];
                const fragment = document.createDocumentFragment();

                const slashIdx = prefix.lastIndexOf('/');
                const albumDir = slashIdx !== -1 ? prefix.slice(0, slashIdx) : '';
                const filePrefix = slashIdx !== -1 ? prefix.slice(slashIdx + 1) : prefix;

                for (let i = 1; i <= count; i++) {
                    const fullSrc = `images/${prefix} (${i}).webp`;
                    const thumbSrc = albumDir
                        ? `images/${albumDir}/thumbs/${filePrefix} (${i}).webp`
                        : fullSrc;
                    const entry = { src: fullSrc, label };
                    items.push(entry);

                    const col = el('div', { className: 'col-lg-3 col-md-4 col-6' });
                    const img = el('img', {
                        src: thumbSrc,
                        alt: `${label} — Fotografia ${i}`,
                        className: 'foto-galeria protected-photo',
                        width: '240',
                        height: '200',
                        loading: 'lazy',
                        decoding: 'async',
                        draggable: 'false',
                        onClick: () => {
                            const idx = items.indexOf(entry);
                            if (idx !== -1) openLightbox(items, idx);
                        }
                    });

                    img.addEventListener('error', () => {
                        const step = img.getAttribute('data-fallback-step') || '0';
                        if (step === '0' && thumbSrc !== entry.src) {
                            img.setAttribute('data-fallback-step', '1');
                            img.src = entry.src;
                            return;
                        }
                        if ((step === '0' || step === '1') && entry.src.endsWith('.webp')) {
                            img.setAttribute('data-fallback-step', '2');
                            entry.src = entry.src.replace(/\.webp$/, '.jpg');
                            img.src = entry.src;
                            return;
                        }
                        const idx = items.indexOf(entry);
                        if (idx !== -1) items.splice(idx, 1);
                        col.remove();
                    });

                    col.appendChild(img);
                    fragment.appendChild(col);
                }

                grid.appendChild(fragment);
            });
        });
    }

    /* ======================================================================
       6. Gestor de Consentimento de Cookies & Conteúdos Externos (RGPD/CNPD)
       ====================================================================== */
    function readConsent() {
        try {
            const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || parsed.version !== CONSENT_VERSION) return null;
            return {
                necessary: true,
                externalMedia: Boolean(parsed.externalMedia),
                analytics: Boolean(parsed.analytics),
                updatedAt: parsed.updatedAt,
                version: CONSENT_VERSION
            };
        } catch (_) {
            return null;
        }
    }

    function saveConsent(prefs) {
        const record = {
            necessary: true,
            externalMedia: Boolean(prefs.externalMedia),
            analytics: Boolean(prefs.analytics),
            updatedAt: new Date().toISOString(),
            version: CONSENT_VERSION
        };
        try {
            localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
        } catch (_) {
            // Ambiente de navegação restrita sem localStorage
        }
        applyConsent(record);
        return record;
    }

    const mapPlaceholderCache = new WeakMap();

    function isTrustedGoogleMapsUrl(rawUrl) {
        try {
            const parsed = new URL(rawUrl);
            const validHost = parsed.hostname === 'www.google.com' || parsed.hostname === 'maps.google.com';
            return parsed.protocol === 'https:' && validHost && parsed.pathname.startsWith('/maps');
        } catch (_) {
            return false;
        }
    }

    function applyConsent(consent) {
        const allowExternal = Boolean(consent && consent.externalMedia);
        document.querySelectorAll('[data-consent-map]').forEach(box => {
            const mapSrc = box.getAttribute('data-consent-map');
            const mapTitle = box.getAttribute('data-map-title') || 'Mapa de localização';
            if (!mapSrc || !isTrustedGoogleMapsUrl(mapSrc)) return;

            if (!mapPlaceholderCache.has(box)) {
                mapPlaceholderCache.set(box, Array.from(box.childNodes).map(n => n.cloneNode(true)));
            }

            if (allowExternal && !box.classList.contains('is-loaded')) {
                box.textContent = '';
                box.classList.add('is-loaded');
                const iframe = el('iframe', {
                    src: mapSrc,
                    title: mapTitle,
                    loading: 'lazy',
                    referrerpolicy: 'no-referrer-when-downgrade',
                    allowfullscreen: true
                });
                box.appendChild(iframe);
            } else if (!allowExternal && box.classList.contains('is-loaded')) {
                box.textContent = '';
                box.classList.remove('is-loaded');
                const cached = mapPlaceholderCache.get(box) || [];
                cached.forEach(node => box.appendChild(node.cloneNode(true)));
            }
        });
    }

    function initCookieManager() {
        // Limpar chave da versão anterior para garantir que nenhum estado antigo pré-ativa cookies
        try {
            localStorage.removeItem(LEGACY_CONSENT_KEY);
        } catch (_) {
            // Ignorar se localStorage estiver indisponível
        }

        const chkExternal = el('input', {
            className: 'form-check-input',
            type: 'checkbox',
            role: 'switch',
            id: 'cookieSwitchExternal'
        });

        const chkAnalytics = el('input', {
            className: 'form-check-input',
            type: 'checkbox',
            role: 'switch',
            id: 'cookieSwitchAnalytics'
        });

        const closeBtn = el('button', {
            type: 'button',
            className: 'btn-close',
            'aria-label': 'Fechar janela de preferências',
            onClick: () => closePopup()
        });

        const overlay = el('div', {
            className: 'cookie-popup-overlay',
            id: 'akidsCookiePopup',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': 'akidsCookieModalLabel',
            onClick: (e) => {
                // Só permite fechar clicando fora se o utilizador já tiver guardado uma escolha anteriormente
                if (e.target === overlay && readConsent() !== null) {
                    closePopup();
                }
            }
        });

        const card = el('div', { className: 'cookie-popup-card' }, [
            el('div', { className: 'd-flex justify-content-between align-items-start mb-2' }, [
                el('div', { className: 'd-flex align-items-center gap-2' }, [
                    el('span', {
                        className: 'trust-icon icon-teal',
                        style: 'width: 40px; height: 40px; font-size: 1.1rem;'
                    }, [el('i', { className: 'fas fa-cookie-bite' })]),
                    el('div', {}, [
                        el('h5', {
                            className: 'fw-bold mb-0',
                            id: 'akidsCookieModalLabel',
                            text: 'Preferências de Privacidade & Cookies'
                        }),
                        el('small', {
                            className: 'text-muted',
                            text: 'AKIDS — Proteção de Dados (RGPD)'
                        })
                    ])
                ]),
                closeBtn
            ]),

            el('p', {
                className: 'small text-muted mb-3 mt-2',
                text: 'Valorizamos a privacidade das famílias e das crianças. Por defeito, os cookies opcionais e mapas externos iniciam desativados. Escolha abaixo as suas preferências e guarde a sua decisão:'
            }),

            // Categoria 1: Necessários
            el('div', { className: 'p-3 rounded-3 bg-light mb-2 border' }, [
                el('div', { className: 'd-flex justify-content-between align-items-center mb-1' }, [
                    el('strong', { className: 'small text-dark', text: '1. Cookies Estritamente Necessários' }),
                    el('span', { className: 'badge bg-secondary rounded-pill', text: 'Sempre Ativos' })
                ]),
                el('p', {
                    className: 'small text-muted mb-0',
                    text: 'Essenciais para memorizar a sua escolha de consentimento e assegurar a segurança técnica da navegação.'
                })
            ]),

            // Categoria 2: Conteúdo Externo (por aceitar / desligado por defeito)
            el('div', { className: 'p-3 rounded-3 bg-light mb-2 border' }, [
                el('div', { className: 'd-flex justify-content-between align-items-center mb-1' }, [
                    el('label', {
                        className: 'small fw-bold text-dark mb-0',
                        for: 'cookieSwitchExternal',
                        style: 'cursor: pointer;',
                        text: '2. Mapas Interativos (Google Maps)'
                    }),
                    el('div', { className: 'form-check form-switch m-0' }, [chkExternal])
                ]),
                el('p', {
                    className: 'small text-muted mb-0',
                    text: 'Permite carregar os mapas de localização diretamente nas páginas Início e Serviços.'
                })
            ]),

            // Categoria 3: Estatísticas (por aceitar / desligado por defeito)
            el('div', { className: 'p-3 rounded-3 bg-light mb-3 border' }, [
                el('div', { className: 'd-flex justify-content-between align-items-center mb-1' }, [
                    el('label', {
                        className: 'small fw-bold text-dark mb-0',
                        for: 'cookieSwitchAnalytics',
                        style: 'cursor: pointer;',
                        text: '3. Métricas Anónimas de Utilização'
                    }),
                    el('div', { className: 'form-check form-switch m-0' }, [chkAnalytics])
                ]),
                el('p', {
                    className: 'small text-muted mb-0',
                    text: 'Ajuda a Associação a melhorar os conteúdos informativos para os Encarregados de Educação.'
                })
            ]),

            // Botões de decisão e gravação alinhados lado a lado na horizontal
            el('div', { className: 'pt-3 border-top' }, [
                el('div', { className: 'cookie-popup-actions' }, [
                    el('button', {
                        type: 'button',
                        className: 'btn btn-outline-secondary',
                        text: 'Rejeitar Opcionais',
                        onClick: () => {
                            chkExternal.checked = false;
                            chkAnalytics.checked = false;
                            saveConsent({ externalMedia: false, analytics: false });
                            closePopup();
                            showToast('Escolhas guardadas: apenas cookies essenciais ativos.');
                        }
                    }),
                    el('button', {
                        type: 'button',
                        className: 'btn btn-outline-primary',
                        text: 'Guardar Escolhas',
                        onClick: () => {
                            saveConsent({
                                externalMedia: chkExternal.checked,
                                analytics: chkAnalytics.checked
                            });
                            closePopup();
                            showToast('As suas escolhas de cookies foram guardadas.');
                        }
                    }),
                    el('button', {
                        type: 'button',
                        className: 'btn btn-primary',
                        text: 'Aceitar Todos',
                        onClick: () => {
                            chkExternal.checked = true;
                            chkAnalytics.checked = true;
                            saveConsent({ externalMedia: true, analytics: true });
                            closePopup();
                            showToast('Todos os cookies foram aceites e guardados.');
                        }
                    })
                ]),
                el('div', { className: 'text-center mt-2' }, [
                    el('a', {
                        href: 'privacidade.html',
                        className: 'small fw-semibold text-muted',
                        text: 'Consultar Política de Privacidade e Cookies'
                    })
                ])
            ])
        ]);

        overlay.appendChild(card);
        document.body.appendChild(overlay);

        function openPopup() {
            const current = readConsent();
            // Se ainda não houver decisão guardada, todas as opções começam desligadas (por aceitar)
            chkExternal.checked = Boolean(current && current.externalMedia);
            chkAnalytics.checked = Boolean(current && current.analytics);
            closeBtn.style.display = current ? '' : 'none';
            overlay.classList.add('is-open');
            document.body.style.overflow = 'hidden';
        }

        function closePopup() {
            overlay.classList.remove('is-open');
            document.body.style.overflow = '';
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && overlay.classList.contains('is-open') && readConsent() !== null) {
                closePopup();
            }
        });

        // Eventos globais para "Gerir Cookies" no rodapé e "Ativar Mapa" nos cartões de mapa
        document.addEventListener('click', (event) => {
            const openTrigger = event.target.closest('[data-open-cookies]');
            if (openTrigger) {
                event.preventDefault();
                openPopup();
                return;
            }

            const enableMapBtn = event.target.closest('[data-enable-external-media]');
            if (enableMapBtn) {
                event.preventDefault();
                const current = readConsent() || { analytics: false };
                saveConsent({ externalMedia: true, analytics: current.analytics });
                closePopup();
                showToast('Mapa interativo ativado e preferência guardada.');
            }
        });

        // Verificar estado inicial ao abrir o site
        const existing = readConsent();
        if (existing) {
            applyConsent(existing);
        } else {
            // Garantir que os mapas começam bloqueados e abrir pop-up inicial (exceto na leitura da própria Política de Privacidade)
            applyConsent({ externalMedia: false, analytics: false });
            const isPrivacyPage = window.location.pathname.toLowerCase().endsWith('privacidade.html');
            if (!isPrivacyPage) {
                openPopup();
            }
        }
    }

    /* ======================================================================
       7. Botão Rápido WhatsApp & Ano Automático
       ====================================================================== */
    function initFloatingWhatsApp() {
        if (document.querySelector('.whatsapp-fab')) return;
        const fab = el('a', {
            href: 'https://wa.me/351917332361',
            target: '_blank',
            rel: 'noopener noreferrer',
            className: 'whatsapp-fab',
            title: 'Falar com a AKIDS no WhatsApp',
            'aria-label': 'Enviar mensagem WhatsApp para a AKIDS'
        }, [el('i', { className: 'fab fa-whatsapp' })]);
        document.body.appendChild(fab);
    }

    /* ======================================================================
       Inicialização Geral
       ====================================================================== */
    document.addEventListener('DOMContentLoaded', () => {
        initMinorPhotoProtection();
        initNavbarAndReveal();
        initOpeningHours();
        initHeroCarousel();
        initAlbumModals();
        initCookieManager();
        initFloatingWhatsApp();
    });
})();
