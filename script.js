import { db } from "./firebase-config.js";
import { collection, query, orderBy, onSnapshot, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

// Smooth scroll effect
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', function (e) {
    const href = this.getAttribute('href');
    if (!href || href === '#') return;
    const target = document.querySelector(href);
    if (!target) return;
    e.preventDefault();
    target.scrollIntoView({ behavior: 'smooth' });
  });
});

// Mobile menu toggle
document.addEventListener('DOMContentLoaded', function () {
  const mobileMenu = document.querySelector('.menu-toggle');
  const navLinks = document.querySelector('nav ul');

  if (mobileMenu && navLinks) {
    mobileMenu.addEventListener('click', function () {
      const isOpen = navLinks.classList.toggle('active');
      mobileMenu.setAttribute('aria-expanded', String(isOpen));
    });

    // Close menu when a nav link is clicked (for mobile UX)
    navLinks.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', function () {
        navLinks.classList.remove('active');
        mobileMenu.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // Active nav link on scroll
  const sections = document.querySelectorAll('main section[id]');
  const navItems = document.querySelectorAll('nav ul li a[href^="#"]');
  if (sections.length && navItems.length) {
    const updateActiveNav = () => {
      const scrollPos = window.scrollY + 160;
      let currentId = sections[0].id;
      sections.forEach(sec => {
        if (scrollPos >= sec.offsetTop) currentId = sec.id;
      });
      navItems.forEach(link => {
        link.classList.toggle('is-active', link.getAttribute('href') === `#${currentId}`);
      });
    };
    window.addEventListener('scroll', updateActiveNav, { passive: true });
    updateActiveNav();
  }
});

// Header scroll effect
const header = document.getElementById('header');
window.addEventListener('scroll', () => {
  if (window.scrollY > 50) {
    header.classList.add('scrolled');
  } else {
    header.classList.remove('scrolled');
  }
});

// Back to top button
const backToTopBtn = document.getElementById('back-to-top');

window.addEventListener('scroll', () => {
  if (window.scrollY > 300) {
    backToTopBtn.style.display = 'flex';
  } else {
    backToTopBtn.style.display = 'none';
  }
});

backToTopBtn.addEventListener('click', function () {
  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  });
});

// Typing Effect for Hero Section
const typingText = document.getElementById('typewriter');
const typingIcon = document.getElementById('typing-icon');

const typingData = [
  { text: 'an IoT Enthusiast.' },
  { text: 'a Web Developer.' },
  { text: 'a Java Developer.' },
  { text: 'a Problem Solver.' },
  { text: 'a Tech Explorer.' },
  { text: 'building the future.' }
];

let wordIndex = 0;
let charIndex = 0;
let isDeleting = false;

function type() {
  if (!typingText) return;

  const currentData = typingData[wordIndex];

  // Set icon class if starting a new word (if icon exists)
  if (charIndex === 0 && !isDeleting && typingIcon && currentData.icon) {
    typingIcon.className = `animated-icon ${currentData.type} ${currentData.icon}`;
  }

  if (isDeleting) {
    typingText.textContent = currentData.text.substring(0, charIndex - 1);
    charIndex--;
  } else {
    typingText.textContent = currentData.text.substring(0, charIndex + 1);
    charIndex++;
  }

  let typeSpeed = isDeleting ? 30 : 80;

  if (!isDeleting && charIndex === currentData.text.length) {
    typeSpeed = 2000; // Pause at end of word
    isDeleting = true;
  } else if (isDeleting && charIndex === 0) {
    isDeleting = false;

    // Animate icon out
    if (typingIcon) typingIcon.classList.add('out');

    setTimeout(() => {
      wordIndex = (wordIndex + 1) % typingData.length;

      if (typingIcon) {
        typingIcon.classList.remove('out');
        void typingIcon.offsetWidth;
      }

      type();
    }, 500); // Wait for out animation
    return;
  }

  setTimeout(type, typeSpeed);
}

// Start typing effect
if (typingText) {
  setTimeout(type, 1000);
}

// Blinking cursor CSS animation (dynamically added for the typing effect)
const style = document.createElement('style');
style.innerHTML = `
  .cursor {
    display: inline-block;
    margin-left: 2px;
    color: var(--accent-color);
    animation: blink 1s step-end infinite;
  }
  @keyframes blink {
    0%, 100% { opacity: 1; }
    50% { opacity: 0; }
  }
`;
document.head.appendChild(style);

// Theme Toggle Logic — follows browser/OS theme by default & remembers manual override
const themeToggle = document.getElementById('theme-toggle');
const themeIcon = themeToggle ? themeToggle.querySelector('i') : null;
const prefersLightQuery = window.matchMedia('(prefers-color-scheme: light)');

function applyTheme(mode) {
  const isLight = mode === 'light';
  document.documentElement.classList.toggle('light-mode', isLight);
  document.body.classList.toggle('light-mode', isLight);
  if (themeIcon) {
    themeIcon.classList.toggle('fa-sun', isLight);
    themeIcon.classList.toggle('fa-moon', !isLight);
  }
  if (themeToggle) {
    themeToggle.setAttribute('title', isLight ? 'Switch to dark mode' : 'Switch to light mode');
    themeToggle.setAttribute('aria-label', isLight ? 'Switch to dark mode' : 'Switch to light mode');
  }
}

const savedTheme = localStorage.getItem('theme');
if (savedTheme === 'light' || savedTheme === 'dark') {
  applyTheme(savedTheme);
} else {
  applyTheme(prefersLightQuery.matches ? 'light' : 'dark');
}

// Keep in sync if user changes browser/OS theme and hasn't manually picked one
prefersLightQuery.addEventListener('change', (e) => {
  if (!localStorage.getItem('theme')) {
    applyTheme(e.matches ? 'light' : 'dark');
  }
});

if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const nextTheme = document.body.classList.contains('light-mode') ? 'dark' : 'light';
    applyTheme(nextTheme);
    localStorage.setItem('theme', nextTheme);
  });
}

// --- LOAD PORTFOLIO PROJECTS — 3D COVERFLOW CAROUSEL ---
(function () {
  const track = document.getElementById('carousel-track');
  const dotsEl = document.getElementById('carousel-dots');
  const prevBtn = document.getElementById('carousel-prev');
  const nextBtn = document.getElementById('carousel-next');
  const emptyEl = document.getElementById('projects-empty');

  if (!track) return;

  const cardThemes = [
    { orb: 'radial-gradient(circle,rgba(124,58,237,.5) 0%,transparent 70%)', glow: 'rgba(124,58,237,.3)', accent: '#7c3aed', iconBg: 'linear-gradient(135deg,rgba(124,58,237,.4),rgba(59,130,246,.2))', iconColor: '#a78bfa', tagColor: '#c4b5fd' },
    { orb: 'radial-gradient(circle,rgba(6,182,212,.5) 0%,transparent 70%)', glow: 'rgba(6,182,212,.3)', accent: '#06b6d4', iconBg: 'linear-gradient(135deg,rgba(6,182,212,.4),rgba(99,102,241,.2))', iconColor: '#67e8f9', tagColor: '#a5f3fc' },
    { orb: 'radial-gradient(circle,rgba(236,72,153,.5) 0%,transparent 70%)', glow: 'rgba(236,72,153,.3)', accent: '#ec4899', iconBg: 'linear-gradient(135deg,rgba(236,72,153,.4),rgba(139,92,246,.2))', iconColor: '#f9a8d4', tagColor: '#fbcfe8' },
    { orb: 'radial-gradient(circle,rgba(245,158,11,.5) 0%,transparent 70%)', glow: 'rgba(245,158,11,.3)', accent: '#f59e0b', iconBg: 'linear-gradient(135deg,rgba(245,158,11,.4),rgba(239,68,68,.2))', iconColor: '#fcd34d', tagColor: '#fde68a' },
    { orb: 'radial-gradient(circle,rgba(16,185,129,.5) 0%,transparent 70%)', glow: 'rgba(16,185,129,.3)', accent: '#10b981', iconBg: 'linear-gradient(135deg,rgba(16,185,129,.4),rgba(59,130,246,.2))', iconColor: '#6ee7b7', tagColor: '#a7f3d0' },
    { orb: 'radial-gradient(circle,rgba(239,68,68,.5) 0%,transparent 70%)', glow: 'rgba(239,68,68,.3)', accent: '#ef4444', iconBg: 'linear-gradient(135deg,rgba(239,68,68,.4),rgba(245,158,11,.2))', iconColor: '#fca5a5', tagColor: '#fecaca' },
  ];
  const icons = ['fa-laptop-code', 'fa-microchip', 'fa-code-branch', 'fa-rocket', 'fa-brain', 'fa-globe'];

  const skillsGrid = document.getElementById('skills-grid');
  let skillCards = [];
  let currentProjects = [];
  const skillAliases = {
    'html5 & css3': ['html', 'css', 'html5', 'css3'],
    'javascript (es6+)': ['javascript', 'js', 'es6'],
    'react.js': ['react', 'reactjs'],
    'node.js & express': ['node', 'express', 'nodejs'],
    'firebase & firestore': ['firebase', 'firestore'],
    'sql & mongodb': ['sql', 'mongodb', 'mongo'],
    'python': ['python'],
    'java': ['java', 'oop', 'dsa'],
    'internet of things (iot)': ['iot', 'internet of things'],
    'git & github': ['git', 'github'],
    'vite & modern tooling': ['vite', 'tooling', 'build']
  };

  function createSkillCard(skill) {
    const card = document.createElement('div');
    card.className = 'skill-card';
    card.setAttribute('data-category', skill.category || 'tools');
    card.dataset.skill = skill.title || 'Unknown Skill';
    card.dataset.tags = (skill.tags || '').toLowerCase();

    const iconClass = skill.iconClass || defaultIconClass(skill.category);
    const progress = skill.progress || 88;
    const tags = skill.tags
      ? skill.tags.split(',').map(t => t.trim()).filter(Boolean)
      : [];

    card.innerHTML = `
      <div class="skill-head">
        <div class="skill-icon"><i class="${escapeHtml(iconClass)}"></i></div>
        <div class="skill-info">
          <h4>${escapeHtml(skill.title)}</h4>
        </div>
      </div>
      <div class="skill-bar">
        <div class="skill-progress" style="width: ${progress}%;"></div>
      </div>
      <div class="skill-projects"><strong>Projects:</strong> <span class="skill-projects-list">No linked projects yet</span></div>
    `;

    return card;
  }

  function defaultIconClass(category) {
    switch ((category || '').toLowerCase()) {
      case 'frontend': return 'fab fa-html5';
      case 'backend': return 'fab fa-node-js';
      case 'iot': return 'fas fa-microchip';
      case 'tools': return 'fas fa-tools';
      default: return 'fas fa-code';
    }
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const FEATURED_LIMIT = 6;

  // Built-in skills merged with Firestore entries (deduped by title)
  // Put Java first so it always appears in the Featured tab
  const extraBuiltInSkills = [
    {
      title: 'Java',
      category: 'backend',
      iconClass: 'fab fa-java',
      progress: 92,
      tags: 'java, oop, dsa, backend',
      featured: true
    },
    {
      title: 'AutoCAD',
      category: 'tools',
      iconClass: 'fas fa-drafting-compass',
      progress: 82,
      tags: 'cad, design, drafting, engineering'
    },
    {
      title: 'Vibe Coding',
      category: 'iot',
      iconClass: 'fas fa-wand-magic-sparkles',
      progress: 90,
      tags: 'ai, prototyping, llm, workflow'
    },
    {
      title: 'Cisco Packet Tracer',
      category: 'tools',
      iconClass: 'fas fa-network-wired',
      progress: 84,
      tags: 'networking, cisco, routing, iot'
    },
    {
      title: 'MATLAB',
      category: 'iot',
      iconClass: 'fas fa-chart-line',
      progress: 78,
      tags: 'simulation, math, signals, engineering'
    }
  ];

  // Built-in featured project merged cleanly if not already in Firestore
  const builtInProjects = [
    {
      title: 'Ayurkaya Clinic',
      description: 'Modern clinic website built for Ayurkaya Clinics with clean service presentation, responsive layout, and seamless patient experience.',
      tags: 'Web App, Frontend, Vercel',
      liveLink: 'https://ayurkaya-clinic-ochre.vercel.app/'
    }
  ];

  function mergeSkills(firestoreSkills) {
    const seen = new Set();
    const merged = [];
    const prioritized = extraBuiltInSkills.filter(s => s.featured);
    const others = extraBuiltInSkills.filter(s => !s.featured);
    [...prioritized, ...firestoreSkills, ...others].forEach(skill => {
      const key = (skill.title || '').trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      merged.push(skill);
    });
    return merged;
  }

  function mergeProjects(firestoreProjects) {
    const seen = new Set();
    const merged = [];
    [...builtInProjects, ...firestoreProjects].forEach(proj => {
      const key = (proj.title || '').trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      merged.push(proj);
    });
    return merged;
  }

  function applySkillFilter(category) {
    const cards = Array.from(document.querySelectorAll('#skills-grid .skill-card'));
    const footerAction = document.getElementById('skills-footer-action');
    const showAllBtn = document.getElementById('skills-show-all-btn');

    if (category === 'featured') {
      cards.forEach((card, idx) => {
        card.classList.toggle('is-hidden', idx >= FEATURED_LIMIT);
      });
      if (footerAction) {
        footerAction.style.display = cards.length > FEATURED_LIMIT ? 'flex' : 'none';
      }
      if (showAllBtn) {
        showAllBtn.innerHTML = `View All Skills (${cards.length}) <i class="fas fa-arrow-right"></i>`;
      }
    } else if (category === 'all') {
      cards.forEach(card => card.classList.remove('is-hidden'));
      if (footerAction) footerAction.style.display = 'none';
    } else {
      cards.forEach(card => {
        card.classList.toggle('is-hidden', card.getAttribute('data-category') !== category);
      });
      if (footerAction) footerAction.style.display = 'none';
    }
  }

  // Expose filter helper for tab buttons & View All button
  window.__applySkillFilter = applySkillFilter;

  function renderSkills(skills) {
    if (!skillsGrid) return;

    if (!skills.length) {
      skillsGrid.innerHTML = `<div class="skill-placeholder"><p>No skills have been added yet.</p></div>`;
      skillCards = [];
      return;
    }

    skillsGrid.innerHTML = '';
    skillCards = skills.map(skill => {
      const card = createSkillCard(skill);
      skillsGrid.appendChild(card);
      return card;
    });

    updateSkillProjectUsage(currentProjects);

    const activeTab = document.querySelector('.skills-tab.active');
    applySkillFilter(activeTab ? activeTab.getAttribute('data-category') : 'featured');
  }

  function initializeSkillProjectBlocks() {
    skillCards.forEach(card => {
      const title = card.querySelector('h4')?.textContent.trim() || '';
      card.dataset.skill = title;
      if (!card.querySelector('.skill-projects')) {
        const note = document.createElement('div');
        note.className = 'skill-projects';
        note.innerHTML = '<strong>Projects:</strong> <span class="skill-projects-list">No linked projects yet</span>';
        card.appendChild(note);
      }
    });
  }

  function normalizeProjectData(projects) {
    return projects.map(proj => ({
      title: proj.title || 'Untitled project',
      tags: proj.tags ? proj.tags.split(',').map(t => t.trim().toLowerCase()).filter(Boolean) : []
    }));
  }

  function updateSkillProjectUsage(projects) {
    const normalizedProjects = normalizeProjectData(projects);
    skillCards.forEach(card => {
      const skillName = (card.dataset.skill || '').toLowerCase();
      const aliases = skillAliases[skillName] || [skillName];
      const listEl = card.querySelector('.skill-projects-list');
      if (!listEl) return;

      const matched = new Set();
      normalizedProjects.forEach(proj => {
        const searchText = [proj.title.toLowerCase(), ...proj.tags].join(' ');
        const isMatch = aliases.some(alias => alias && (proj.tags.includes(alias) || searchText.includes(alias)));
        if (isMatch) {
          matched.add(proj.title);
        }
      });

      if (matched.size) {
        const projectNames = Array.from(matched);
        const label = projectNames.length === 1 ? 'Used in 1 project:' : `Used in ${projectNames.length} projects:`;
        listEl.textContent = `${label} ${projectNames.join(', ')}`;
      } else {
        listEl.textContent = 'Not used in listed projects yet';
      }
    });
  }

  initializeSkillProjectBlocks();

  let cards = [];   // DOM card elements
  let current = 0; // active index

  // Position classes applied based on offset from active
  const posClass = ['is-prev2', 'is-prev', 'is-active', 'is-next', 'is-next2'];

  function applyPositions() {
    const len = cards.length;
    cards.forEach((card, i) => {
      // Remove all position classes
      card.classList.remove('is-active', 'is-prev', 'is-next', 'is-prev2', 'is-next2', 'is-hidden');

      const offset = ((i - current) % len + len) % len;
      // offset: 0 = active, 1 = next, 2 = next2, len-1 = prev, len-2 = prev2
      if (offset === 0) {
        card.classList.add('is-active');
      } else if (offset === 1) {
        card.classList.add('is-next');
      } else if (offset === 2) {
        card.classList.add('is-next2');
      } else if (offset === len - 1) {
        card.classList.add('is-prev');
      } else if (offset === len - 2) {
        card.classList.add('is-prev2');
      } else {
        card.classList.add('is-hidden');
      }
    });

    // Update dots
    document.querySelectorAll('.carousel-dot').forEach((dot, i) => {
      dot.classList.toggle('is-active', i === current);
    });
  }

  function goTo(index) {
    current = ((index % cards.length) + cards.length) % cards.length;
    applyPositions();
  }

  function buildCarousel(projects) {
    track.innerHTML = '';
    dotsEl.innerHTML = '';
    cards = [];

    if (projects.length === 0) {
      if (emptyEl) emptyEl.style.display = 'block';
      return;
    }
    if (emptyEl) emptyEl.style.display = 'none';

    projects.forEach((proj, idx) => {
      const icon = icons[idx % icons.length];

      const githubUrl = proj.githubLink || (!proj.liveLink ? proj.link : '') || '';
      const linkedinUrl = proj.linkedinLink || '';
      const liveUrl = proj.liveLink || '';

      let buttonsHtml = '';
      if (liveUrl) buttonsHtml += `<a href="${liveUrl}" target="_blank" rel="noopener noreferrer" class="project-button btn-live"><i class="fas fa-arrow-up-right-from-square"></i> Live Site</a>`;
      if (githubUrl) buttonsHtml += `<a href="${githubUrl}" target="_blank" rel="noopener noreferrer" class="project-button btn-github"><i class="fab fa-github"></i> GitHub</a>`;
      if (linkedinUrl) buttonsHtml += `<a href="${linkedinUrl}" target="_blank" rel="noopener noreferrer" class="project-button btn-linkedin"><i class="fab fa-linkedin"></i> LinkedIn</a>`;
      if (!buttonsHtml && proj.link) buttonsHtml = `<a href="${proj.link}" target="_blank" rel="noopener noreferrer" class="project-button btn-live"><i class="fas fa-external-link-alt"></i> View</a>`;

      const tagsHtml = proj.tags
        ? proj.tags.split(',').map(t => t.trim()).filter(Boolean)
          .map(t => `<span class="project-tag">${t}</span>`).join('')
        : '';

      const div = document.createElement('div');
      div.className = 'project';
      div.innerHTML = `
        <div class="project-top-bar">
          <div class="project-icon-wrap"><i class="fas ${icon}"></i></div>
          ${tagsHtml ? `<div class="project-tags">${tagsHtml}</div>` : ''}
        </div>
        <h3>${proj.title}</h3>
        <p>${proj.description}</p>
        <div class="project-divider"></div>
        ${buttonsHtml ? `<div class="project-actions">${buttonsHtml}</div>` : ''}
      `;

      // Click on side cards to navigate to them
      div.addEventListener('click', () => {
        const cls = div.classList;
        if (cls.contains('is-prev') || cls.contains('is-prev2')) {
          goTo(current - 1);
        } else if (cls.contains('is-next') || cls.contains('is-next2')) {
          goTo(current + 1);
        }
      });

      track.appendChild(div);
      cards.push(div);

      // Dot
      const dot = document.createElement('button');
      dot.className = 'carousel-dot';
      dot.setAttribute('aria-label', `Go to project ${idx + 1}`);
      dot.addEventListener('click', () => goTo(idx));
      dotsEl.appendChild(dot);
    });

    current = 0;
    applyPositions();
  }

  // Render built-in entries immediately so Ayurkaya & new skills show even before/without Firestore
  currentProjects = mergeProjects([]);
  buildCarousel(currentProjects);
  renderSkills(mergeSkills([]));

  // Firebase listener
  const q = query(collection(db, "projects"), orderBy("createdAt", "desc"));
  onSnapshot(q, (snapshot) => {
    const firestoreProjects = [];
    snapshot.forEach(d => firestoreProjects.push(d.data()));
    const projects = mergeProjects(firestoreProjects);
    currentProjects = projects;
    buildCarousel(projects);
    updateSkillProjectUsage(projects);
    const statProjects = document.getElementById('stat-projects-live');
    if (statProjects) statProjects.textContent = projects.length ? `${projects.length}+` : '—';
  });

  // Load skill cards from Firestore
  const skillsQuery = query(collection(db, "skills"), orderBy("createdAt", "desc"));
  onSnapshot(skillsQuery, (snapshot) => {
    const firestoreSkills = [];
    snapshot.forEach(doc => firestoreSkills.push(doc.data()));
    const skills = mergeSkills(firestoreSkills);
    renderSkills(skills);
    const statSkills = document.getElementById('stat-skills-live');
    if (statSkills) statSkills.textContent = skills.length ? `${skills.length}+` : '—';
  });

  // Buttons
  prevBtn && prevBtn.addEventListener('click', () => goTo(current - 1));
  nextBtn && nextBtn.addEventListener('click', () => goTo(current + 1));

  // Keyboard
  document.addEventListener('keydown', (e) => {
    const projectsSection = document.getElementById('projects');
    if (!projectsSection) return;
    const rect = projectsSection.getBoundingClientRect();
    if (rect.top > window.innerHeight || rect.bottom < 0) return;
    if (e.key === 'ArrowLeft') goTo(current - 1);
    if (e.key === 'ArrowRight') goTo(current + 1);
  });

  // Touch / swipe
  let touchStartX = 0;
  track.addEventListener('touchstart', e => { touchStartX = e.touches[0].clientX; }, { passive: true });
  track.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 40) dx < 0 ? goTo(current + 1) : goTo(current - 1);
  });
})();


// --- LOAD DYNAMIC ABOUT ME TEXT ---

(async () => {
  try {
    const aboutSnap = await getDoc(doc(db, "siteContent", "about"));
    if (aboutSnap.exists()) {
      const data = aboutSnap.data();
      const aboutSection = document.getElementById('about');
      if (aboutSection && (data.p1 || data.p2)) {
        const paragraphs = aboutSection.querySelectorAll('p');
        if (paragraphs[0] && data.p1) paragraphs[0].textContent = data.p1;
        if (paragraphs[1] && data.p2) paragraphs[1].textContent = data.p2;
      }
    }
  } catch (err) {
    console.log("Dynamic about text not loaded (using static fallback):", err.message);
  }
})();

// --- LOAD DYNAMIC CONTACT DETAILS ---
(async () => {
  try {
    const contactSnap = await getDoc(doc(db, "siteContent", "contact"));
    const container = document.getElementById('contact-cards-container');
    const socialContainer = document.getElementById('social-links-container');

    if (contactSnap.exists() && container) {
      const data = contactSnap.data();
      container.innerHTML = '';
      let socialHtml = '';

      if (data.email) {
        container.innerHTML += `
          <a href="mailto:${data.email}" class="contact-card" style="--card-glow:rgba(234,67,53,0.3); --card-border:#ea4335; --card-icon-color:#ea4335; --card-icon-bg:linear-gradient(135deg,#ea4335,#ff6b6b); --card-shadow:rgba(234,67,53,0.4);">
            <div class="contact-card-icon"><i class="fas fa-envelope"></i></div>
            <h4>Email Me</h4>
            <p>${data.email}</p>
            <div class="contact-action-badge">Send Email &rarr;</div>
          </a>`;
        socialHtml += `<a href="mailto:${data.email}" target="_blank" title="Email"><i class="fas fa-envelope"></i></a>`;
      }

      if (data.phone) {
        container.innerHTML += `
          <a href="tel:${data.phone}" class="contact-card" style="--card-glow:rgba(16,185,129,0.3); --card-border:#10b981; --card-icon-color:#10b981; --card-icon-bg:linear-gradient(135deg,#10b981,#059669); --card-shadow:rgba(16,185,129,0.4);">
            <div class="contact-card-icon"><i class="fas fa-phone-alt"></i></div>
            <h4>Phone / Call</h4>
            <p>${data.phone}</p>
            <div class="contact-action-badge">Call Directly &rarr;</div>
          </a>`;
      }

      if (data.linkedin) {
        container.innerHTML += `
          <a href="${data.linkedin}" target="_blank" class="contact-card" style="--card-glow:rgba(0,119,181,0.3); --card-border:#0077b5; --card-icon-color:#0077b5; --card-icon-bg:linear-gradient(135deg,#0077b5,#0e76a8); --card-shadow:rgba(0,119,181,0.4);">
            <div class="contact-card-icon"><i class="fab fa-linkedin-in"></i></div>
            <h4>LinkedIn</h4>
            <p>Connect on LinkedIn</p>
            <div class="contact-action-badge">View Profile &rarr;</div>
          </a>`;
        socialHtml += `<a href="${data.linkedin}" target="_blank" title="LinkedIn"><i class="fab fa-linkedin-in"></i></a>`;
      }

      if (data.github) {
        container.innerHTML += `
          <a href="${data.github}" target="_blank" class="contact-card" style="--card-glow:rgba(167,139,250,0.3); --card-border:#a78bfa; --card-icon-color:#a78bfa; --card-icon-bg:linear-gradient(135deg,#7c3aed,#58a6ff); --card-shadow:rgba(124,58,237,0.4);">
            <div class="contact-card-icon"><i class="fab fa-github"></i></div>
            <h4>GitHub</h4>
            <p>Explore Code Repos</p>
            <div class="contact-action-badge">View Repos &rarr;</div>
          </a>`;
        socialHtml += `<a href="${data.github}" target="_blank" title="GitHub"><i class="fab fa-github"></i></a>`;
      }

      if (data.instagram) {
        socialHtml += `<a href="${data.instagram}" target="_blank" title="Instagram"><i class="fab fa-instagram"></i></a>`;
      }

      if (socialHtml && socialContainer) {
        socialContainer.innerHTML = socialHtml;
      }
    } else if (container) {
      container.innerHTML = `
        <a href="mailto:deep2006deep@gmail.com" class="contact-card" style="--card-glow:rgba(234,67,53,0.3); --card-border:#ea4335; --card-icon-color:#ea4335; --card-icon-bg:linear-gradient(135deg,#ea4335,#ff6b6b); --card-shadow:rgba(234,67,53,0.4);">
          <div class="contact-card-icon"><i class="fas fa-envelope"></i></div>
          <h4>Email Me</h4>
          <p>deep2006deep@gmail.com</p>
          <div class="contact-action-badge">Send Email &rarr;</div>
        </a>
        <a href="https://linkedin.com/in/deepsingh7208" target="_blank" class="contact-card" style="--card-glow:rgba(0,119,181,0.3); --card-border:#0077b5; --card-icon-color:#0077b5; --card-icon-bg:linear-gradient(135deg,#0077b5,#0e76a8); --card-shadow:rgba(0,119,181,0.4);">
          <div class="contact-card-icon"><i class="fab fa-linkedin-in"></i></div>
          <h4>LinkedIn</h4>
          <p>deepsingh7208</p>
          <div class="contact-action-badge">View Profile &rarr;</div>
        </a>
        <a href="https://github.com/singhdeep4" target="_blank" class="contact-card" style="--card-glow:rgba(167,139,250,0.3); --card-border:#a78bfa; --card-icon-color:#a78bfa; --card-icon-bg:linear-gradient(135deg,#7c3aed,#58a6ff); --card-shadow:rgba(124,58,237,0.4);">
          <div class="contact-card-icon"><i class="fab fa-github"></i></div>
          <h4>GitHub</h4>
          <p>singhdeep4</p>
          <div class="contact-action-badge">View Repos &rarr;</div>
        </a>
      `;
    }
  } catch (err) {
    console.log("Dynamic contact details not loaded (using fallback):", err.message);
  }
})();

// --- SKILLS TAB FILTERING (Featured default + category tabs + View All) ---
(function () {
  const tabs = document.querySelectorAll('.skills-tab');
  const showAllBtn = document.getElementById('skills-show-all-btn');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      const category = tab.getAttribute('data-category');
      if (typeof window.__applySkillFilter === 'function') {
        window.__applySkillFilter(category);
      }
    });
  });

  if (showAllBtn) {
    showAllBtn.addEventListener('click', () => {
      const allTab = document.querySelector('.skills-tab[data-category="all"]');
      if (allTab) allTab.click();
    });
  }
})();