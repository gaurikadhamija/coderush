(() => {
  'use strict';

  const STAKEHOLDER_DATA = {
    farmer: {
      kicker: 'Producer & Originator',
      title: 'Farmer',
      image: './src/assets/images/workspace/wheat-harvest.webp',
      imageAlt: 'Indian farmer harvesting golden wheat in early morning light',
      caption: 'Farm-gate lot registration & portable financial reputation',
      description:
        'Farmers register harvested crop lots, log weighbridge and moisture records, and build a portable financial history that helps accelerate fair payment.',
      ctaLabel: 'Explore Farmer Features',
      ctaTarget: '#features',
      activities: [
        'Register crop harvests with lot quantity, grade, and origin details.',
        'Track crop-to-cash progress from farm-gate dispatch to recorded settlement status.',
        'Build a Farmer Financial Passport backed by verified trade settlements.',
        'Track proposed settlement amounts after delivery and invoice checks are complete.',
      ],
    },
    buyer: {
      kicker: 'Procurement & Offtaker',
      title: 'Buyer',
      image: './src/assets/images/agri_buyer_inspection_1798097740542.jpg',
      imageAlt: 'Procurement buyer inspecting wheat grain samples alongside a farmer in a modern warehouse',
      caption: 'Quality grading, weighbridge checks & verified billing',
      description:
        'Buyers verify incoming produce quality against purchase orders, confirm delivery weights, and authorize clean settlements with full invoice confidence.',
      ctaLabel: 'View Verification Flow',
      ctaTarget: '#how-it-works',
      activities: [
        'Inspect verified harvest lots and moisture test records before acceptance.',
        'Approve digital invoices matched directly to weighbridge and dispatch proofs.',
        'Avoid disputed billing with automated duplicate invoice screening.',
        'Trigger transparent milestone settlements upon warehouse receipt.',
      ],
    },
    transporter: {
      kicker: 'Logistics & Custody',
      title: 'Transporter',
      image: './src/assets/images/workspace/crop-transport.webp',
      imageAlt: 'Agricultural transport truck carrying harvested grain along a rural road',
      caption: 'Route custody handoffs & live corridor weather alerts',
      description:
        'Transporters log pickup timestamps, transit checkpoints, and destination handoffs while monitoring route weather windows to protect crop quality.',
      ctaLabel: 'See Transit Workflow',
      ctaTarget: '#how-it-works',
      activities: [
        'Confirm farm-gate pickup and bind consignment weight to the trade lot.',
        'Monitor weather intelligence alerts for rain or humidity along transit corridors.',
        'Capture digital proof of delivery at buyer warehouses or mandis.',
        'Track verified freight obligations after cargo handoff is acknowledged.',
      ],
    },
    financier: {
      kicker: 'Working Capital & Risk',
      title: 'Financier',
      image: './src/assets/images/workspace/farmer-finance-review.webp',
      imageAlt: 'Farmer and financial advisor reviewing trade financing records together',
      caption: 'Single-pledge invoice screening & passport-backed assessment',
      description:
        'Financiers review accepted invoices and selected farmer credentials to assess potential working-capital offers, with duplicate-pledge checks.',
      ctaLabel: 'Inspect Risk Controls',
      ctaTarget: '#features',
      activities: [
        'Verify invoice authenticity against physical dispatch and buyer confirmation.',
        'Detect duplicate or previously pledged invoices before releasing capital.',
        'Assess creditworthiness using verified Farmer Financial Passport records.',
        'Review proposed repayment milestones linked to approved settlement batches.',
      ],
    },
  };

  const FEATURES_DATA = {
    'crop-to-cash': {
      kicker: 'Module 01 · Supply Chain Visibility',
      title: 'Crop-to-Cash Tracking',
      description:
        'Crop-to-Cash Tracking creates a unified milestone ledger connecting farm-gate harvest registration, transit custody, buyer inspection, invoice acceptance, and settlement status.',
      points: [
        'Links physical lot weight and moisture readings directly to trade milestones.',
        'Gives farmers, buyers, and lenders a shared view of settlement readiness.',
        'Reduces payment delays caused by missing paper receipts or manual reconciliation.',
      ],
      roles: 'Farmers, Buyers, Transporters, Financiers',
    },
    'invoice-verification': {
      kicker: 'Module 02 · Document Integrity',
      title: 'Invoice Verification',
      description:
        'Invoice Verification validates every trade invoice against weighbridge tickets, dispatch logs, and buyer purchase terms before funds are committed.',
      points: [
        'Cross-checks quantity, grade, and unit pricing against approved trade orders.',
        'Prevents mismatched or unverified paperwork from entering settlement queues.',
        'Produces an auditable verification trail for every approved agricultural invoice.',
      ],
      roles: 'Buyers, Financiers, Farmers',
    },
    'smart-settlement': {
      kicker: 'Module 03 · Financial Reconciliation',
      title: 'Smart Settlement',
      description:
        'Smart Settlement calculates proposed net obligations after agreed delivery, quality, and invoice checkpoints are recorded. Participants review and approve the resulting settlement batch.',
      points: [
        'Calculates proposed net obligations across farmers, logistics partners, buyers, and financiers.',
        'Eliminates manual follow-ups after buyer warehouse acceptance is recorded.',
        'Ensures predictable, rule-based settlement timing across every harvest cycle.',
      ],
      roles: 'Farmers, Buyers, Transporters, Financiers',
    },
    'weather-intelligence': {
      kicker: 'Module 04 · Climate Context',
      title: 'Weather Intelligence',
      description:
        'Weather Intelligence pairs regional rainfall, temperature, and humidity signals with harvest storage and transit schedules to reduce spoilage risk.',
      points: [
        'Alerts logistics coordinators to adverse weather along active crop corridors.',
        'Contextualizes moisture variance during harvest intake and grading.',
        'Helps stakeholders time dispatches and storage for stronger grade retention.',
      ],
      roles: 'Farmers, Transporters, Buyers',
    },
    'farmer-passport': {
      kicker: 'Module 05 · Verified Reputation',
      title: 'Farmer Financial Passport',
      description:
        'Farmer Financial Passport compiles verified harvest deliveries, quality compliance, and completed settlements into a portable trust profile.',
      points: [
        'Turns consistent seasonal deliveries into credible financial history.',
        'Helps farmers qualify for timely working capital with lower friction.',
        'Reduces onboarding and due-diligence time for agricultural financiers.',
      ],
      roles: 'Farmers, Financiers',
    },
    'duplicate-detection': {
      kicker: 'Module 06 · Fraud Prevention',
      title: 'Duplicate Invoice Detection',
      description:
        'Duplicate Invoice Detection screens every submitted invoice fingerprint to ensure the same crop lot or receipt cannot be pledged twice.',
      points: [
        'Detects matching invoice IDs, overlapping weighbridge slips, and lot hashes.',
        'Protects financiers from double-financing exposure across multiple desks.',
        'Preserves trust across verified buyer and producer networks.',
      ],
      roles: 'Financiers, Buyers',
    },
  };

  const SHOWCASE_STAGES = [
    {
      stage: 'Stage 01 · Harvest Registered',
      note: 'Origin weight & moisture verified at farm gate',
      progress: '28%',
    },
    {
      stage: 'Stage 02 · Transit Monitored',
      note: 'Clear weather corridor · GPS custody active',
      progress: '56%',
    },
    {
      stage: 'Stage 03 · Invoice Verified',
      note: 'Unique invoice hash · Zero duplicate pledges',
      progress: '82%',
    },
    {
      stage: 'Stage 04 · Smart Settlement',
      note: 'Settlement proposal prepared · Awaiting approvals',
      progress: '100%',
    },
  ];

  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const SESSION_KEY = 'agrisettlex_demo_session';

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function scrollToSection(selector) {
    const target = document.querySelector(selector);
    if (!target) {
      return;
    }
    target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }

  function setFieldError(input, errorEl, message) {
    if (!input || !errorEl) {
      return;
    }
    if (message) {
      input.classList.add('is-invalid');
      input.setAttribute('aria-invalid', 'true');
      errorEl.textContent = message;
      errorEl.hidden = false;
    } else {
      input.classList.remove('is-invalid');
      input.removeAttribute('aria-invalid');
      errorEl.textContent = '';
      errorEl.hidden = true;
    }
  }

  function readSavedSession() {
    try {
      const raw = window.localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveSession(user, remember) {
    try {
      if (remember) {
        window.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
      } else {
        window.localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage errors on restricted file:// environments
    }
  }

  function clearSavedSession() {
    if (window.AgriSettleXAPI) window.AgriSettleXAPI.logout();
    try {
      window.localStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  function initNavigation() {
    const header = document.getElementById('site-header');
    const toggleBtn = document.getElementById('mobile-menu-toggle');
    const mobileDrawer = document.getElementById('mobile-nav-drawer');
    const navLinks = Array.from(document.querySelectorAll('.nav-link, .mobile-nav-link'));
    const sectionIds = ['home', 'about', 'features', 'how-it-works', 'contact'];

    function setMobileMenuState(isOpen) {
      if (!toggleBtn || !mobileDrawer) {
        return;
      }
      toggleBtn.setAttribute('aria-expanded', String(isOpen));
      mobileDrawer.hidden = !isOpen;
    }

    function updateActiveNav(activeId) {
      navLinks.forEach((link) => {
        const matches = link.getAttribute('data-section') === activeId;
        link.classList.toggle('is-active', matches);
      });
    }

    if (toggleBtn && mobileDrawer) {
      toggleBtn.addEventListener('click', () => {
        const isExpanded = toggleBtn.getAttribute('aria-expanded') === 'true';
        setMobileMenuState(!isExpanded);
      });
    }

    document.querySelectorAll('#landing-view a[href^="#"]').forEach((anchor) => {
      anchor.addEventListener('click', (event) => {
        const href = anchor.getAttribute('href');
        if (!href || href === '#') {
          return;
        }
        const target = document.querySelector(href);
        if (target) {
          event.preventDefault();
          scrollToSection(href);
          setMobileMenuState(false);
        }
      });
    });

    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting && entry.target.id) {
              updateActiveNav(entry.target.id);
            }
          });
        },
        {
          rootMargin: '-35% 0px -50% 0px',
          threshold: 0.05,
        }
      );

      sectionIds.forEach((id) => {
        const section = document.getElementById(id);
        if (section) {
          observer.observe(section);
        }
      });
    }

    window.addEventListener(
      'scroll',
      () => {
        if (header) {
          header.classList.toggle('is-scrolled', window.scrollY > 24);
        }
      },
      { passive: true }
    );

    return {
      closeMobileMenu: () => setMobileMenuState(false),
    };
  }

  function initStakeholderSelector() {
    const tabs = Array.from(document.querySelectorAll('.stakeholder-tab'));
    const panel = document.getElementById('stakeholder-panel');
    if (!tabs.length || !panel) {
      return;
    }

    function renderStakeholder(roleKey, animate = true) {
      const data = STAKEHOLDER_DATA[roleKey];
      if (!data) {
        return;
      }

      tabs.forEach((tab) => {
        const isSelected = tab.getAttribute('data-stakeholder') === roleKey;
        tab.classList.toggle('is-active', isSelected);
        tab.setAttribute('aria-selected', String(isSelected));
        if (isSelected) {
          panel.setAttribute('aria-labelledby', tab.id);
        }
      });

      if (animate) {
        panel.classList.remove('is-switching');
        void panel.offsetWidth;
        panel.classList.add('is-switching');
      }

      panel.innerHTML = '';

      const summaryCol = document.createElement('div');
      const kicker = document.createElement('p');
      kicker.className = 'stakeholder-role-kicker';
      kicker.textContent = data.kicker;

      const title = document.createElement('h3');
      title.className = 'stakeholder-role-title';
      title.textContent = data.title;

      const desc = document.createElement('p');
      desc.className = 'stakeholder-role-desc';
      desc.textContent = data.description;

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'btn btn-sage btn-shimmer';
      actionBtn.textContent = data.ctaLabel + ' ';
      const arrow = document.createElement('span');
      arrow.className = 'btn-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.innerHTML = '&rarr;';
      actionBtn.appendChild(arrow);
      actionBtn.addEventListener('click', () => scrollToSection(data.ctaTarget));

      summaryCol.append(kicker, title, desc, actionBtn);

      const activitiesBox = document.createElement('div');
      activitiesBox.className = 'stakeholder-activities-box';

      const activitiesHeading = document.createElement('h4');
      activitiesHeading.className = 'activities-heading';
      activitiesHeading.textContent = `Core ${data.title} Activities on AgriSettleX`;

      const list = document.createElement('ul');
      list.className = 'activities-list';

      data.activities.forEach((activityText, idx) => {
        const li = document.createElement('li');
        li.style.setProperty('--item-idx', String(idx));

        const iconSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        iconSvg.setAttribute('viewBox', '0 0 24 24');
        iconSvg.setAttribute('fill', 'none');
        iconSvg.setAttribute('stroke', 'currentColor');
        iconSvg.setAttribute('stroke-width', '2');
        iconSvg.setAttribute('class', 'activity-check');
        iconSvg.setAttribute('aria-hidden', 'true');

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', 'M5 13l4 4L19 7');
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        iconSvg.appendChild(path);

        const textSpan = document.createElement('span');
        textSpan.textContent = activityText;

        li.append(iconSvg, textSpan);
        list.appendChild(li);
      });

      activitiesBox.append(activitiesHeading, list);

      const mediaFrame = document.createElement('div');
      mediaFrame.className = 'stakeholder-media-frame';
      const img = document.createElement('img');
      img.src = data.image || './src/assets/images/workspace/field-sunrise.webp';
      img.alt = data.imageAlt || `${data.title} workflow on AgriSettleX`;
      img.className = 'stakeholder-media-photo';
      img.loading = 'lazy';
      img.setAttribute('referrerpolicy', 'no-referrer');
      const scrim = document.createElement('div');
      scrim.className = 'stakeholder-media-scrim';
      scrim.setAttribute('aria-hidden', 'true');
      const caption = document.createElement('div');
      caption.className = 'stakeholder-media-caption';
      caption.textContent = data.caption || '';
      mediaFrame.append(img, scrim, caption);

      const rightCol = document.createElement('div');
      rightCol.className = 'stakeholder-right-col';
      rightCol.append(mediaFrame, activitiesBox);

      panel.append(summaryCol, rightCol);
    }

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const roleKey = tab.getAttribute('data-stakeholder');
        if (roleKey) {
          renderStakeholder(roleKey, true);
        }
      });
    });

    renderStakeholder('farmer', false);
  }

  function createModalController() {
    let activeModal = null;
    let lastFocusedElement = null;

    function openModal(modalId) {
      const modal = document.getElementById(modalId);
      if (!modal) {
        return;
      }
      lastFocusedElement = document.activeElement;
      modal.hidden = false;
      activeModal = modal;
      document.body.style.overflow = 'hidden';

      const closeButton = modal.querySelector('.modal-close');
      if (closeButton) {
        closeButton.focus();
      }
    }

    function closeModal(modalId) {
      const modal = modalId ? document.getElementById(modalId) : activeModal;
      if (!modal || modal.hidden) {
        return;
      }
      modal.hidden = true;
      activeModal = null;
      document.body.style.overflow = '';

      if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
        lastFocusedElement.focus();
      }
    }

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-close-modal');
        closeModal(id);
      });
    });

    document.querySelectorAll('#feature-modal').forEach((backdrop) => {
      backdrop.addEventListener('click', (event) => {
        if (event.target === backdrop) {
          closeModal(backdrop.id);
        }
      });
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && activeModal) {
        closeModal(activeModal.id);
      }
    });

    return { openModal, closeModal };
  }

  function initFeatureModals(modalController) {
    const kickerEl = document.getElementById('feature-modal-kicker');
    const titleEl = document.getElementById('feature-modal-title');
    const descEl = document.getElementById('feature-modal-description');
    const pointsEl = document.getElementById('feature-modal-points');
    const rolesEl = document.getElementById('feature-modal-roles');
    const ctaEl = document.getElementById('feature-modal-cta');

    function openFeatureDetail(featureKey) {
      const feature = FEATURES_DATA[featureKey];
      if (!feature || !titleEl || !descEl || !pointsEl || !rolesEl || !kickerEl) {
        return;
      }

      kickerEl.textContent = feature.kicker;
      titleEl.textContent = feature.title;
      descEl.textContent = feature.description;
      rolesEl.textContent = feature.roles;

      pointsEl.innerHTML = '';
      feature.points.forEach((point) => {
        const li = document.createElement('li');
        li.textContent = point;
        pointsEl.appendChild(li);
      });

      modalController.openModal('feature-modal');
    }

    document.querySelectorAll('[data-feature-btn]').forEach((button) => {
      button.addEventListener('click', () => {
        const key = button.getAttribute('data-feature-btn');
        if (key) {
          openFeatureDetail(key);
        }
      });
    });

    if (ctaEl) {
      ctaEl.addEventListener('click', () => {
        modalController.closeModal('feature-modal');
        scrollToSection('#stakeholders');
      });
    }
  }

  function initCtaButtons(navController) {
    document.querySelectorAll('[data-scroll-target]').forEach((button) => {
      button.addEventListener('click', () => {
        const target = button.getAttribute('data-scroll-target');
        if (target) {
          navController.closeMobileMenu();
          scrollToSection(target);
        }
      });
    });
  }

  function initContactForm() {
    const form = document.getElementById('contact-form');
    if (!form) {
      return;
    }

    const nameInput = document.getElementById('contact-name');
    const emailInput = document.getElementById('contact-email');
    const messageInput = document.getElementById('contact-message');
    const nameError = document.getElementById('error-name');
    const emailError = document.getElementById('error-email');
    const messageError = document.getElementById('error-message');
    const successBox = document.getElementById('contact-success');
    const successText = document.getElementById('contact-success-text');

    function validateForm() {
      let isValid = true;
      const nameVal = nameInput.value.trim();
      const emailVal = emailInput.value.trim();
      const messageVal = messageInput.value.trim();

      if (!nameVal) {
        setFieldError(nameInput, nameError, 'Please enter your name.');
        isValid = false;
      } else {
        setFieldError(nameInput, nameError, '');
      }

      if (!emailVal) {
        setFieldError(emailInput, emailError, 'Please enter your email address.');
        isValid = false;
      } else if (!EMAIL_REGEX.test(emailVal)) {
        setFieldError(emailInput, emailError, 'Please enter a valid email address (e.g. name@domain.com).');
        isValid = false;
      } else {
        setFieldError(emailInput, emailError, '');
      }

      if (!messageVal) {
        setFieldError(messageInput, messageError, 'Please enter a brief message.');
        isValid = false;
      } else {
        setFieldError(messageInput, messageError, '');
      }

      return isValid;
    }

    [nameInput, emailInput, messageInput].forEach((input) => {
      if (!input) {
        return;
      }
      input.addEventListener('input', () => {
        if (successBox) {
          successBox.hidden = true;
        }
        if (input.classList.contains('is-invalid')) {
          validateForm();
        }
      });
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!validateForm()) {
        if (successBox) {
          successBox.hidden = true;
        }
        return;
      }

      const senderName = nameInput.value.trim();
      form.reset();
      if (successBox && successText) {
        successText.textContent = `Thank you, ${senderName}. Your inquiry has been validated and recorded in this frontend demo.`;
        successBox.hidden = false;
      }
    });
  }

  function initBotanicalMotes() {
    const container = document.getElementById('botanical-motes');
    if (!container || prefersReducedMotion()) {
      return;
    }

    const moteCount = 24;
    for (let i = 0; i < moteCount; i += 1) {
      const mote = document.createElement('span');
      mote.className = 'botanical-mote';

      const size = 3 + ((i * 7) % 6);
      const left = (i * 4.2 + ((i % 3) * 2.1)) % 100;
      const duration = 12 + ((i * 3) % 10);
      const delay = -((i * 1.7) % 14);
      const drift = (i % 2 === 0 ? 1 : -1) * (20 + (i % 5) * 14);
      const opacity = (0.28 + (i % 4) * 0.12).toFixed(2);

      mote.style.width = `${size}px`;
      mote.style.height = `${size}px`;
      mote.style.left = `${left}%`;
      mote.style.setProperty('--mote-duration', `${duration}s`);
      mote.style.setProperty('--mote-delay', `${delay}s`);
      mote.style.setProperty('--mote-drift', `${drift}px`);
      mote.style.setProperty('--mote-opacity', opacity);

      container.appendChild(mote);
    }
  }

  function initInteractiveTilt() {
    if (prefersReducedMotion()) {
      return;
    }

    const surfaces = Array.from(document.querySelectorAll('[data-tilt]'));
    surfaces.forEach((surface) => {
      surface.addEventListener('mousemove', (event) => {
        const rect = surface.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        const rotateY = ((x - centerX) / centerX) * 4.5;
        const rotateX = ((centerY - y) / centerY) * 4.5;

        surface.classList.add('is-tilting');
        surface.style.setProperty('--tilt-rx', `${rotateX.toFixed(2)}deg`);
        surface.style.setProperty('--tilt-ry', `${rotateY.toFixed(2)}deg`);
        surface.style.setProperty('--mouse-x', `${((x / rect.width) * 100).toFixed(1)}%`);
        surface.style.setProperty('--mouse-y', `${((y / rect.height) * 100).toFixed(1)}%`);
      });

      surface.addEventListener('mouseleave', () => {
        surface.classList.remove('is-tilting');
        surface.style.setProperty('--tilt-rx', '0deg');
        surface.style.setProperty('--tilt-ry', '0deg');
      });
    });
  }

  function initShowcaseCycle() {
    const stageEl = document.getElementById('showcase-cycle-stage');
    const noteEl = document.getElementById('showcase-cycle-note');
    const fillEl = document.getElementById('showcase-cycle-fill');

    if (!stageEl || !noteEl || !fillEl) {
      return;
    }

    let index = 2;
    const applyStage = (item) => {
      stageEl.textContent = item.stage;
      noteEl.textContent = item.note;
      fillEl.style.width = item.progress;
    };

    applyStage(SHOWCASE_STAGES[index]);

    if (prefersReducedMotion()) {
      return;
    }

    window.setInterval(() => {
      index = (index + 1) % SHOWCASE_STAGES.length;
      stageEl.style.opacity = '0';
      noteEl.style.opacity = '0';

      window.setTimeout(() => {
        applyStage(SHOWCASE_STAGES[index]);
        stageEl.style.opacity = '1';
        noteEl.style.opacity = '1';
      }, 200);
    }, 3600);
  }

  function animateCounter(el) {
    const targetValue = Number(el.getAttribute('data-count-to'));
    const suffix = el.getAttribute('data-count-suffix') || '';
    if (!Number.isFinite(targetValue) || prefersReducedMotion()) {
      el.textContent = `${targetValue}${suffix}`;
      return;
    }

    const duration = 900;
    const startTime = performance.now();

    function tick(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(eased * targetValue);
      el.textContent = `${current}${suffix}`;
      if (progress < 1) {
        window.requestAnimationFrame(tick);
      }
    }

    window.requestAnimationFrame(tick);
  }

  function initScrollEnhancements() {
    const backToTopBtn = document.getElementById('back-to-top');
    const revealElements = Array.from(document.querySelectorAll('.reveal-on-scroll'));
    const countElements = Array.from(document.querySelectorAll('[data-count-to]'));

    document.documentElement.classList.add('js-enhanced');

    if ('IntersectionObserver' in window) {
      const revealObserver = new IntersectionObserver(
        (entries, observer) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              observer.unobserve(entry.target);
            }
          });
        },
        {
          threshold: 0.12,
          rootMargin: '0px 0px -30px 0px',
        }
      );

      revealElements.forEach((el) => revealObserver.observe(el));

      const counterObserver = new IntersectionObserver(
        (entries, observer) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              animateCounter(entry.target);
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.35 }
      );

      countElements.forEach((el) => counterObserver.observe(el));
    } else {
      revealElements.forEach((el) => el.classList.add('is-visible'));
    }

    let ticking = false;
    const updateScrollEffects = () => {
      const maxScroll = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
      const ratio = Math.min(Math.max(window.scrollY / maxScroll, 0), 1);
      document.documentElement.style.setProperty('--scroll-progress', ratio.toFixed(4));

      if (backToTopBtn) {
        backToTopBtn.hidden = window.scrollY < 360;
      }

      ticking = false;
    };

    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          window.requestAnimationFrame(updateScrollEffects);
          ticking = true;
        }
      },
      { passive: true }
    );

    updateScrollEffects();

    if (backToTopBtn) {
      backToTopBtn.addEventListener('click', () => {
        scrollToSection('#home');
      });
    }

    const footerYear = document.getElementById('footer-year');
    if (footerYear) {
      footerYear.textContent = String(new Date().getFullYear());
    }
  }

  function initAuthAndAppFlow(navController) {
    const { ROLE_CONFIG, createWorkspaceController } = window.AgriSettleX;

    const landingView = document.getElementById('landing-view');
    const authView = document.getElementById('auth-view');
    const workspaceView = document.getElementById('workspace-view');

    const tabSignIn = document.getElementById('tab-signin');
    const tabRegister = document.getElementById('tab-register');
    const signInForm = document.getElementById('signin-form');
    const registerForm = document.getElementById('register-form');

    const signInEmail = document.getElementById('signin-email');
    const signInPassword = document.getElementById('signin-password');
    const signInRole = document.getElementById('signin-role');
    const signInRemember = document.getElementById('signin-remember');
    const signInEmailErr = document.getElementById('signin-error-email');
    const signInPwErr = document.getElementById('signin-error-password');
    const signInTogglePw = document.getElementById('signin-toggle-pw');
    const forgotBtn = document.getElementById('signin-forgot-btn');
    const forgotNotice = document.getElementById('signin-forgot-notice');

    const regName = document.getElementById('reg-name');
    const regEmail = document.getElementById('reg-email');
    const regRole = document.getElementById('reg-role');
    const regPassword = document.getElementById('reg-password');
    const regConfirm = document.getElementById('reg-confirm');
    const regNameErr = document.getElementById('reg-error-name');
    const regEmailErr = document.getElementById('reg-error-email');
    const regRoleErr = document.getElementById('reg-error-role');
    const regPwErr = document.getElementById('reg-error-password');
    const regConfirmErr = document.getElementById('reg-error-confirm');
    const regTogglePw = document.getElementById('reg-toggle-pw');

    function showView(viewName) {
      if (landingView) {
        landingView.hidden = viewName !== 'landing';
      }
      if (authView) {
        authView.hidden = viewName !== 'auth';
      }
      if (workspaceView) {
        workspaceView.hidden = viewName !== 'workspace';
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }

    function setAuthMode(mode) {
      const isSignIn = mode === 'signin';
      if (tabSignIn && tabRegister) {
        tabSignIn.classList.toggle('is-active', isSignIn);
        tabSignIn.setAttribute('aria-selected', String(isSignIn));
        tabRegister.classList.toggle('is-active', !isSignIn);
        tabRegister.setAttribute('aria-selected', String(!isSignIn));
      }
      if (signInForm) {
        signInForm.hidden = !isSignIn;
      }
      if (registerForm) {
        registerForm.hidden = isSignIn;
      }
    }

    function openAuthPage(mode) {
      navController.closeMobileMenu();
      setAuthMode(mode);
      showView('auth');
    }

    const workspaceController = createWorkspaceController({
      onLogout: () => {
        clearSavedSession();
        workspaceController.reset();
        openAuthPage('signin');
      },
    });

    // The workspace brand is an in-app home control. Do not let the browser
    // resolve a relative URL (which can expose a server directory listing).
    const workspaceHomeBrand = document.getElementById('ws-brand-home');
    workspaceHomeBrand?.addEventListener('click', (event) => {
      event.preventDefault();
      clearSavedSession();
      workspaceController.reset();
      showView('landing');
      if (window.history?.replaceState) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search + '#home');
      }
    });

    function enterWorkspace(user, remember = false, apiToken = null) {
      if (window.AgriSettleXAPI) window.AgriSettleXAPI.setToken(apiToken);
      // API sessions are kept in sessionStorage; only local demo sessions are remembered.
      saveSession(user, apiToken ? false : remember);
      workspaceController.mount(user);
      showView('workspace');
    }

    function bindPasswordToggle(btn, input) {
      if (!btn || !input) {
        return;
      }
      btn.addEventListener('click', () => {
        const isHidden = input.type === 'password';
        input.type = isHidden ? 'text' : 'password';
        btn.textContent = isHidden ? 'Hide' : 'Show';
        btn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
      });
    }

    bindPasswordToggle(signInTogglePw, signInPassword);
    bindPasswordToggle(regTogglePw, regPassword);

    [document.getElementById('nav-login-btn'), document.getElementById('mobile-login-btn')].forEach((btn) => {
      if (btn) {
        btn.addEventListener('click', () => openAuthPage('signin'));
      }
    });

    [document.getElementById('nav-get-started-btn'), document.getElementById('mobile-get-started-btn')].forEach((btn) => {
      if (btn) {
        btn.addEventListener('click', () => openAuthPage('register'));
      }
    });

    document.getElementById('auth-back-landing')?.addEventListener('click', () => showView('landing'));
    document.getElementById('auth-brand-home')?.addEventListener('click', (e) => {
      e.preventDefault();
      showView('landing');
    });

    tabSignIn?.addEventListener('click', () => setAuthMode('signin'));
    tabRegister?.addEventListener('click', () => setAuthMode('register'));
    document.getElementById('switch-to-register')?.addEventListener('click', () => setAuthMode('register'));
    document.getElementById('switch-to-signin')?.addEventListener('click', () => setAuthMode('signin'));

    forgotBtn?.addEventListener('click', () => {
      if (forgotNotice) {
        forgotNotice.hidden = !forgotNotice.hidden;
      }
    });

    const googleSignInBtn = document.getElementById('signin-google-btn');
    googleSignInBtn?.addEventListener('click', async () => {
      if (!window.AgriSettleXFirebaseAuth) {
        setFieldError(signInPassword, signInPwErr, 'Google Sign-In is still initializing. Please try again.');
        return;
      }
      const prevText = googleSignInBtn.textContent;
      googleSignInBtn.disabled = true;
      googleSignInBtn.textContent = 'Connecting Google...';
      try {
        const idToken = await window.AgriSettleXFirebaseAuth.signInWithGooglePopup();
        const result = await window.AgriSettleXAPI.firebaseLogin(idToken);
        const user = result.user;
        enterWorkspace({ id: user.id, name: user.fullName, email: user.email, role: user.role }, false, result.token);
      } catch (error) {
        setFieldError(signInPassword, signInPwErr, error.message || 'Google Sign-In failed.');
      } finally {
        googleSignInBtn.disabled = false;
        googleSignInBtn.textContent = prevText;
      }
    });

    // Quick Stakeholder Role Sign-In Buttons (authenticates against live backend API)
    document.querySelectorAll('[data-demo-role]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const roleKey = btn.getAttribute('data-demo-role');
        const cfg = ROLE_CONFIG[roleKey];
        if (!cfg) {
          return;
        }
        if (signInEmail) {
          signInEmail.value = cfg.demoEmail;
        }
        if (signInPassword) {
          signInPassword.value = 'Demo@12345';
        }
        if (signInRole) {
          signInRole.value = cfg.key;
        }
        const originalText = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Signing in...';
        try {
          const result = await window.AgriSettleXAPI.login({ email: cfg.demoEmail, password: 'Demo@12345' });
          const user = result.user;
          enterWorkspace({ id: user.id, name: user.fullName, email: user.email, role: user.role }, false, result.token);
        } catch (error) {
          setFieldError(signInPassword, signInPwErr, error.message || 'Unable to sign in via API.');
        } finally {
          btn.disabled = false;
          btn.textContent = originalText;
        }
      });
    });

    [
      [signInEmail, signInEmailErr],
      [signInPassword, signInPwErr],
      [regName, regNameErr],
      [regEmail, regEmailErr],
      [regRole, regRoleErr],
      [regPassword, regPwErr],
      [regConfirm, regConfirmErr],
    ].forEach(([input, errEl]) => {
      if (!input || !errEl) return;
      const evt = input.tagName === 'SELECT' ? 'change' : 'input';
      input.addEventListener(evt, () => {
        if (input.classList.contains('is-invalid')) {
          setFieldError(input, errEl, '');
        }
      });
    });

    // Sign In Form Validation & API Authentication
    signInForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      let valid = true;
      const emailVal = signInEmail.value.trim();
      const pwVal = signInPassword.value;
      const roleVal = signInRole.value || 'farmer';

      if (!emailVal) { setFieldError(signInEmail, signInEmailErr, 'Please enter your email address.'); valid = false; }
      else if (!EMAIL_REGEX.test(emailVal)) { setFieldError(signInEmail, signInEmailErr, 'Please enter a valid email address.'); valid = false; }
      else setFieldError(signInEmail, signInEmailErr, '');

      if (!pwVal) { setFieldError(signInPassword, signInPwErr, 'Please enter your password.'); valid = false; }
      else if (pwVal.length < 6) { setFieldError(signInPassword, signInPwErr, 'Password must be at least 6 characters.'); valid = false; }
      else setFieldError(signInPassword, signInPwErr, '');
      if (!valid) return;

      const submitBtn = signInForm.querySelector('button[type="submit"]');
      const origHtml = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Signing in...';
      }
      try {
        const result = await window.AgriSettleXAPI.login({ email: emailVal, password: pwVal });
        const user = result.user;
        enterWorkspace({ id: user.id, name: user.fullName, email: user.email, role: user.role }, false, result.token);
      } catch (error) {
        setFieldError(signInPassword, signInPwErr, error.message || 'Unable to sign in. Check your API connection.');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = origHtml;
        }
      }
    });

    // Registration Form Validation & API Registration
    registerForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      let valid = true;
      const nameVal = regName.value.trim();
      const emailVal = regEmail.value.trim();
      const roleVal = regRole.value;
      const pwVal = regPassword.value;
      const confirmVal = regConfirm.value;

      if (!nameVal) { setFieldError(regName, regNameErr, 'Please enter your full name.'); valid = false; }
      else setFieldError(regName, regNameErr, '');
      if (!emailVal) { setFieldError(regEmail, regEmailErr, 'Please enter your email address.'); valid = false; }
      else if (!EMAIL_REGEX.test(emailVal)) { setFieldError(regEmail, regEmailErr, 'Please enter a valid email address.'); valid = false; }
      else setFieldError(regEmail, regEmailErr, '');
      if (!roleVal || !ROLE_CONFIG[roleVal] || roleVal === 'admin') { setFieldError(regRole, regRoleErr, 'Please select a valid stakeholder role.'); valid = false; }
      else setFieldError(regRole, regRoleErr, '');
      if (!pwVal) { setFieldError(regPassword, regPwErr, 'Please create a password.'); valid = false; }
      else if (pwVal.length < 10) { setFieldError(regPassword, regPwErr, 'Password must contain at least 10 characters.'); valid = false; }
      else setFieldError(regPassword, regPwErr, '');
      if (!confirmVal) { setFieldError(regConfirm, regConfirmErr, 'Please confirm your password.'); valid = false; }
      else if (confirmVal !== pwVal) { setFieldError(regConfirm, regConfirmErr, 'Passwords do not match.'); valid = false; }
      else setFieldError(regConfirm, regConfirmErr, '');
      if (!valid) return;

      const submitBtn = registerForm.querySelector('button[type="submit"]');
      const origHtml = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Creating account...';
      }
      try {
        const result = await window.AgriSettleXAPI.register({ fullName: nameVal, email: emailVal, password: pwVal, role: roleVal });
        const user = result.user;
        enterWorkspace({ id: user.id, name: user.fullName, email: user.email, role: user.role }, false, result.token);
      } catch (error) {
        setFieldError(regEmail, regEmailErr, error.message || 'Unable to register. Check your API connection.');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = origHtml;
        }
      }
    });

    showView('landing');
  }

  document.addEventListener('DOMContentLoaded', () => {
    const navController = initNavigation();
    const modalController = createModalController();

    initStakeholderSelector();
    initFeatureModals(modalController);
    initCtaButtons(navController);
    initContactForm();
    initBotanicalMotes();
    initInteractiveTilt();
    initShowcaseCycle();
    initScrollEnhancements();
    initAuthAndAppFlow(navController);
  });
})();
