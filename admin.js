// admin.js — Portfolio Admin Dashboard Logic
import { auth, provider, db } from "./firebase-config.js";
import {
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import {
  collection,
  addDoc,
  serverTimestamp,
  getDocs,
  doc,
  deleteDoc,
  orderBy,
  query,
  onSnapshot,
  setDoc,
  getDoc,
  updateDoc
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

// ==========================================
// THEME (Follows browser/OS + remembers choice)
// ==========================================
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
}

const savedTheme = localStorage.getItem('theme');
applyTheme(savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : (prefersLightQuery.matches ? 'light' : 'dark'));

prefersLightQuery.addEventListener('change', (e) => {
  if (!localStorage.getItem('theme')) {
    applyTheme(e.matches ? 'light' : 'dark');
  }
});

themeToggle?.addEventListener('click', () => {
  const next = document.body.classList.contains('light-mode') ? 'dark' : 'light';
  applyTheme(next);
  localStorage.setItem('theme', next);
});

// ==========================================
// TABS & MODALS
// ==========================================
function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${tabName}`));
}

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.querySelectorAll('[data-switch-tab]').forEach(link => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    switchTab(link.dataset.switchTab);
  });
});

function openModal(id) {
  document.getElementById(id)?.classList.add('open');
}

function closeModal(id) {
  document.getElementById(id)?.classList.remove('open');
}

document.querySelectorAll('[data-close-modal]').forEach(btn => {
  btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
});

document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.classList.remove('open');
  });
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open'));
  }
});

// Quick Add template buttons
document.querySelectorAll('[data-prefill-title]').forEach(btn => {
  btn.addEventListener('click', () => {
    switchTab('quick-add');
    document.getElementById('qa-title').value = btn.dataset.prefillTitle || '';
    document.getElementById('qa-link').value = btn.dataset.prefillUrl || '';
    document.getElementById('qa-desc').value = btn.dataset.prefillDesc || '';
    document.getElementById('qa-tags').value = btn.dataset.prefillTags || '';
    document.getElementById('qa-title').focus();
  });
});

// ==========================================
// ELEMENTS & HELPERS
// ==========================================
const loginScreen      = document.getElementById('login-screen');
const dashboardScreen  = document.getElementById('dashboard-screen');
const loginBtn         = document.getElementById('login-btn');
const logoutBtn        = document.getElementById('logout-btn');
const loginError       = document.getElementById('login-error');
const userEmailDisplay = document.getElementById('user-email-display');
const statusToast      = document.getElementById('status-toast');

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let toastTimer = null;
function showToast(message, type = 'loading', duration = 3500) {
  if (toastTimer) clearTimeout(toastTimer);
  statusToast.className = `status-toast ${type}`;

  const icons = {
    loading: '<div class="spinner"></div>',
    success: '<i class="fas fa-check-circle"></i>',
    error:   '<i class="fas fa-exclamation-circle"></i>'
  };

  statusToast.innerHTML = `${icons[type] || ''}<span>${escapeHtml(message)}</span>`;
  statusToast.style.display = 'flex';

  if (type !== 'loading') {
    toastTimer = setTimeout(() => {
      statusToast.style.display = 'none';
    }, duration);
  }
}

// ==========================================
// AUTHENTICATION
// ==========================================
const ALLOWED_ADMIN_EMAILS = ['deep2006deep@gmail.com'];
const GOOGLE_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#fff" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#fff" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#fff" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>`;

let listenersStarted = false;

onAuthStateChanged(auth, async (user) => {
  if (user) {
    const userEmail = (user.email || '').trim().toLowerCase();
    let isAdmin = ALLOWED_ADMIN_EMAILS.includes(userEmail);

    if (!isAdmin) {
      try {
        const adminsSnap = await getDocs(collection(db, "admins"));
        adminsSnap.forEach((adminDoc) => {
          const data = adminDoc.data();
          if (data.email && data.email.trim().toLowerCase() === userEmail) {
            isAdmin = true;
          }
        });
      } catch (err) {
        console.warn("Could not read 'admins' collection:", err.message);
      }
    }

    if (isAdmin) {
      showDashboard(user);
    } else {
      await signOut(auth);
      showLoginError(`Access denied. "${user.email}" is not an authorized admin.`);
    }
  } else {
    loginScreen.style.display = 'flex';
    dashboardScreen.style.display = 'none';
  }
});

function showDashboard(user) {
  loginScreen.style.display = 'none';
  dashboardScreen.style.display = 'block';
  userEmailDisplay.textContent = user.email;
  document.getElementById('user-avatar').textContent = (user.email || 'A')[0].toUpperCase();

  if (!listenersStarted) {
    listenersStarted = true;
    loadProjects();
    loadSkills();
    loadAbout();
    loadContactDetails();
  }
}

function showLoginError(msg) {
  loginError.textContent = msg;
  loginError.style.display = 'block';
}

loginBtn?.addEventListener('click', async () => {
  loginBtn.disabled = true;
  loginBtn.innerHTML = `<div class="spinner"></div> Signing in…`;
  loginError.style.display = 'none';

  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    console.error("Login error:", err);
    let msg = "Login failed. Please try again.";
    if (err.code === 'auth/popup-blocked') {
      msg = "Popup was blocked. Please allow popups for this site and try again.";
    } else if (err.code === 'auth/popup-closed-by-user') {
      msg = "Sign-in was cancelled. Please try again.";
    } else if (err.code === 'auth/unauthorized-domain') {
      msg = "This domain is not authorized in Firebase Console → Authentication → Authorized Domains.";
    }
    showLoginError(msg);
  } finally {
    loginBtn.disabled = false;
    loginBtn.innerHTML = `${GOOGLE_ICON_SVG} Sign in with Google`;
  }
});

logoutBtn?.addEventListener('click', async () => {
  await signOut(auth);
  showToast("Logged out successfully.", "success");
});

document.getElementById('create-admin-doc-btn')?.addEventListener('click', async (e) => {
  e.preventDefault();
  if (!auth.currentUser) {
    showToast('Not signed in.', 'error');
    return;
  }
  const { uid, email } = auth.currentUser;
  if (!confirm(`Register admin document for ${email}?`)) return;
  try {
    showToast('Creating admin document…', 'loading');
    await setDoc(doc(db, 'admins', uid), { email, createdAt: serverTimestamp() });
    showToast('Admin document saved.', 'success');
  } catch (err) {
    showToast('Error: ' + err.message, 'error');
  }
});

// ==========================================
// DATA CACHES & DEFAULT SKILLS
// ==========================================
const projectsCache = {};
const skillsCache = {};

const defaultSkills = [
  { title: 'Java', category: 'backend', iconClass: 'fab fa-java', progress: 92, tags: 'Java, OOP, DSA, Backend' },
  { title: 'HTML5 & CSS3', category: 'frontend', iconClass: 'fab fa-html5', progress: 92, tags: 'HTML, CSS, HTML5, CSS3' },
  { title: 'JavaScript (ES6+)', category: 'frontend', iconClass: 'fab fa-js-square', progress: 88, tags: 'JavaScript, ES6, JS' },
  { title: 'React.js', category: 'frontend', iconClass: 'fab fa-react', progress: 84, tags: 'React, React.js, JSX' },
  { title: 'Node.js & Express', category: 'backend', iconClass: 'fab fa-node-js', progress: 80, tags: 'Node.js, Express, Node' },
  { title: 'Firebase & Firestore', category: 'backend', iconClass: 'fas fa-fire', progress: 86, tags: 'Firebase, Firestore, Auth' },
  { title: 'SQL & MongoDB', category: 'backend', iconClass: 'fas fa-database', progress: 78, tags: 'SQL, MongoDB, Database' },
  { title: 'Python', category: 'iot', iconClass: 'fab fa-python', progress: 85, tags: 'Python, Scripting, ML' },
  { title: 'Internet of Things (IoT)', category: 'iot', iconClass: 'fas fa-microchip', progress: 88, tags: 'IoT, Embedded, Sensors' },
  { title: 'Vibe Coding', category: 'iot', iconClass: 'fas fa-wand-magic-sparkles', progress: 90, tags: 'AI, Prototyping, LLM' },
  { title: 'MATLAB', category: 'iot', iconClass: 'fas fa-chart-line', progress: 78, tags: 'MATLAB, Simulation, Math' },
  { title: 'AutoCAD', category: 'tools', iconClass: 'fas fa-drafting-compass', progress: 82, tags: 'AutoCAD, CAD, Drafting' },
  { title: 'Cisco Packet Tracer', category: 'tools', iconClass: 'fas fa-network-wired', progress: 84, tags: 'Networking, Cisco, Routing' },
  { title: 'Git & GitHub', category: 'tools', iconClass: 'fab fa-git-alt', progress: 86, tags: 'Git, GitHub, Version Control' },
  { title: 'Vite & Modern Tooling', category: 'tools', iconClass: 'fas fa-bolt', progress: 80, tags: 'Vite, Build, Tooling' }
];

const categoryLabels = {
  frontend: 'Frontend',
  backend: 'Backend & DB',
  iot: 'AI & IoT',
  tools: 'Tools & Cloud'
};

// ==========================================
// LOAD PROJECTS
// ==========================================
function loadProjects() {
  const listEl = document.getElementById('admin-project-list');
  const countBadge = document.getElementById('projects-count');
  const statEl = document.getElementById('stat-projects');

  const q = query(collection(db, "projects"), orderBy("createdAt", "desc"));

  onSnapshot(q, (snapshot) => {
    const count = snapshot.size;
    if (countBadge) countBadge.textContent = count;
    if (statEl) statEl.textContent = count;

    Object.keys(projectsCache).forEach(k => delete projectsCache[k]);
    listEl.innerHTML = '';

    if (snapshot.empty) {
      listEl.innerHTML = `
        <div class="empty-state">
          <i class="fas fa-folder-open"></i>
          <p>No Firestore projects yet. Add your first one above!</p>
        </div>`;
      return;
    }

    snapshot.forEach((docSnap) => {
      const proj = docSnap.data();
      const id = docSnap.id;
      projectsCache[id] = proj;

      const primaryUrl = proj.liveLink || proj.githubLink || proj.link || '';
      const item = document.createElement('div');
      item.className = 'list-item';

      item.innerHTML = `
        <div class="list-item-icon"><i class="fas fa-folder"></i></div>
        <div class="list-item-info">
          <strong>${escapeHtml(proj.title)}</strong>
          <span class="list-item-meta">${primaryUrl ? escapeHtml(primaryUrl) : 'No URL added'}</span>
          ${proj.tags ? `<span class="list-item-tags">${escapeHtml(proj.tags)}</span>` : ''}
        </div>
        <div class="list-item-actions">
          ${primaryUrl ? `<a href="${escapeHtml(primaryUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm" title="Open Link"><i class="fas fa-external-link-alt"></i></a>` : ''}
          <button type="button" class="btn btn-secondary btn-sm js-edit-project" data-id="${escapeHtml(id)}"><i class="fas fa-pen"></i> Edit</button>
          <button type="button" class="btn btn-danger btn-sm js-delete-project" data-id="${escapeHtml(id)}" title="Delete"><i class="fas fa-trash"></i></button>
        </div>
      `;
      listEl.appendChild(item);
    });
  }, (err) => {
    console.error("Error loading projects:", err);
    showToast("Error loading projects: " + err.message, "error");
  });
}

// Delegated click handlers for project list (safe against quotes/special chars)
document.getElementById('admin-project-list')?.addEventListener('click', async (e) => {
  const editBtn = e.target.closest('.js-edit-project');
  if (editBtn) {
    const id = editBtn.dataset.id;
    const proj = projectsCache[id];
    if (!proj) return;
    document.getElementById('edit-proj-id').value = id;
    document.getElementById('edit-proj-title').value = proj.title || '';
    document.getElementById('edit-proj-live').value = proj.liveLink || '';
    document.getElementById('edit-proj-github').value = proj.githubLink || (!proj.liveLink ? (proj.link || '') : '');
    document.getElementById('edit-proj-linkedin').value = proj.linkedinLink || '';
    document.getElementById('edit-proj-desc').value = proj.description || '';
    document.getElementById('edit-proj-tags').value = proj.tags || '';
    openModal('edit-modal');
    return;
  }

  const delBtn = e.target.closest('.js-delete-project');
  if (delBtn) {
    const id = delBtn.dataset.id;
    const proj = projectsCache[id];
    const title = proj?.title || 'this project';
    if (!confirm(`Delete "${title}"? This cannot be undone.`)) return;
    showToast('Deleting project…', 'loading');
    try {
      await deleteDoc(doc(db, 'projects', id));
      showToast(`"${title}" deleted.`, 'success');
    } catch (err) {
      showToast('Error deleting: ' + err.message, 'error');
    }
  }
});

// ==========================================
// LOAD SKILLS
// ==========================================
function loadSkills() {
  const listEl = document.getElementById('admin-skill-list');
  const countBadge = document.getElementById('skills-count');
  const statEl = document.getElementById('stat-skills');

  const q = query(collection(db, "skills"), orderBy("createdAt", "desc"));

  onSnapshot(q, (snapshot) => {
    const count = snapshot.size;
    if (countBadge) countBadge.textContent = count;
    if (statEl) statEl.textContent = count;

    Object.keys(skillsCache).forEach(k => delete skillsCache[k]);
    listEl.innerHTML = '';

    if (snapshot.empty) {
      listEl.innerHTML = `
        <div class="empty-state">
          <i class="fas fa-layer-group"></i>
          <p>No Firestore skills yet. Add one above or click "Import Default Skills".</p>
        </div>`;
      return;
    }

    snapshot.forEach((docSnap) => {
      const skill = docSnap.data();
      const id = docSnap.id;
      skillsCache[id] = skill;

      const label = categoryLabels[(skill.category || '').toLowerCase()] || 'Uncategorized';
      const pct = skill.progress ? ` · ${skill.progress}%` : '';

      const item = document.createElement('div');
      item.className = 'list-item';
      item.innerHTML = `
        <div class="list-item-icon"><i class="${escapeHtml(skill.iconClass || 'fas fa-code')}"></i></div>
        <div class="list-item-info">
          <strong>${escapeHtml(skill.title)}</strong>
          <span class="list-item-meta">${escapeHtml(label)}${escapeHtml(pct)}</span>
          ${skill.tags ? `<span class="list-item-tags">${escapeHtml(skill.tags)}</span>` : ''}
        </div>
        <div class="list-item-actions">
          <button type="button" class="btn btn-secondary btn-sm js-edit-skill" data-id="${escapeHtml(id)}"><i class="fas fa-pen"></i> Edit</button>
          <button type="button" class="btn btn-danger btn-sm js-delete-skill" data-id="${escapeHtml(id)}" title="Delete"><i class="fas fa-trash"></i></button>
        </div>
      `;
      listEl.appendChild(item);
    });
  }, (err) => {
    console.error("Error loading skills:", err);
    showToast("Error loading skills: " + err.message, "error");
  });
}

// Delegated click handlers for skill list
document.getElementById('admin-skill-list')?.addEventListener('click', async (e) => {
  const editBtn = e.target.closest('.js-edit-skill');
  if (editBtn) {
    const id = editBtn.dataset.id;
    const skill = skillsCache[id];
    if (!skill) return;
    document.getElementById('edit-skill-id').value = id;
    document.getElementById('edit-skill-name').value = skill.title || '';
    document.getElementById('edit-skill-category').value = skill.category || 'tools';
    document.getElementById('edit-skill-icon').value = skill.iconClass || '';
    document.getElementById('edit-skill-progress').value = skill.progress || 85;
    document.getElementById('edit-skill-tags').value = skill.tags || '';
    openModal('edit-skill-modal');
    return;
  }

  const delBtn = e.target.closest('.js-delete-skill');
  if (delBtn) {
    const id = delBtn.dataset.id;
    const skill = skillsCache[id];
    const title = skill?.title || 'this skill';
    if (!confirm(`Delete skill "${title}"?`)) return;
    showToast('Deleting skill…', 'loading');
    try {
      await deleteDoc(doc(db, 'skills', id));
      showToast(`Skill "${title}" deleted.`, 'success');
    } catch (err) {
      showToast('Error deleting skill: ' + err.message, 'error');
    }
  }
});

// ==========================================
// ADD / EDIT / IMPORT SKILLS
// ==========================================
document.getElementById('skill-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = document.getElementById('skill-name').value.trim();
  const category = document.getElementById('skill-category').value;
  const iconClass = document.getElementById('skill-icon').value.trim();
  const progress = Math.min(100, Math.max(10, Number(document.getElementById('skill-progress').value) || 85));
  const tags = document.getElementById('skill-tags').value.trim();
  const btn = document.getElementById('skill-add-btn');

  btn.disabled = true;
  showToast('Saving skill…', 'loading');
  try {
    await addDoc(collection(db, 'skills'), {
      title,
      category,
      iconClass,
      progress,
      tags,
      createdAt: serverTimestamp()
    });
    showToast(`Skill "${title}" added!`, 'success');
    e.target.reset();
    document.getElementById('skill-progress').value = 85;
  } catch (err) {
    showToast('Error adding skill: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
  }
});

document.getElementById('edit-skill-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('edit-skill-id').value;
  const title = document.getElementById('edit-skill-name').value.trim();
  const category = document.getElementById('edit-skill-category').value;
  const iconClass = document.getElementById('edit-skill-icon').value.trim();
  const progress = Math.min(100, Math.max(10, Number(document.getElementById('edit-skill-progress').value) || 85));
  const tags = document.getElementById('edit-skill-tags').value.trim();
  const btn = document.getElementById('edit-skill-save-btn');
  if (!id) return;

  btn.disabled = true;
  showToast('Updating skill…', 'loading');
  try {
    await updateDoc(doc(db, 'skills', id), {
      title,
      category,
      iconClass,
      progress,
      tags,
      updatedAt: serverTimestamp()
    });
    closeModal('edit-skill-modal');
    showToast(`Skill "${title}" updated!`, 'success');
  } catch (err) {
    showToast('Error updating skill: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
  }
});

document.getElementById('import-default-skills')?.addEventListener('click', async () => {
  if (!confirm('Import missing default skills (including AutoCAD, Vibe Coding, Cisco Packet Tracer, MATLAB) into Firestore?')) return;
  showToast('Importing default skills…', 'loading');
  try {
    const existing = new Set(Object.values(skillsCache).map(s => (s.title || '').trim().toLowerCase()));
    const additions = defaultSkills.filter(s => !existing.has(s.title.toLowerCase()));
    if (!additions.length) {
      showToast('All default skills are already in Firestore.', 'success');
      return;
    }
    for (const s of additions) {
      await addDoc(collection(db, 'skills'), {
        title: s.title,
        category: s.category,
        iconClass: s.iconClass,
        progress: s.progress,
        tags: s.tags,
        createdAt: serverTimestamp()
      });
    }
    showToast(`Imported ${additions.length} skills!`, 'success');
  } catch (err) {
    showToast('Error importing skills: ' + err.message, 'error');
  }
});

// ==========================================
// ADD / EDIT / QUICK-ADD PROJECTS
// ==========================================
document.getElementById('upload-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title    = document.getElementById('proj-title').value.trim();
  const liveLink = document.getElementById('proj-live').value.trim();
  const github   = document.getElementById('proj-github').value.trim();
  const linkedin = document.getElementById('proj-linkedin').value.trim();
  const desc     = document.getElementById('proj-desc').value.trim();
  const tags     = document.getElementById('proj-tags').value.trim();
  const btn      = document.getElementById('submit-btn');

  btn.disabled = true;
  showToast('Saving project…', 'loading');
  try {
    await addDoc(collection(db, 'projects'), {
      title,
      description: desc,
      liveLink,
      githubLink: github,
      linkedinLink: linkedin,
      link: liveLink || github || linkedin,
      tags,
      createdAt: serverTimestamp()
    });
    showToast(`"${title}" added!`, 'success');
    e.target.reset();
  } catch (err) {
    showToast('Error: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
  }
});

document.getElementById('edit-project-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id       = document.getElementById('edit-proj-id').value;
  const title    = document.getElementById('edit-proj-title').value.trim();
  const liveLink = document.getElementById('edit-proj-live').value.trim();
  const github   = document.getElementById('edit-proj-github').value.trim();
  const linkedin = document.getElementById('edit-proj-linkedin').value.trim();
  const desc     = document.getElementById('edit-proj-desc').value.trim();
  const tags     = document.getElementById('edit-proj-tags').value.trim();
  const btn      = document.getElementById('edit-save-btn');
  if (!id) return;

  btn.disabled = true;
  showToast('Updating project…', 'loading');
  try {
    await updateDoc(doc(db, 'projects', id), {
      title,
      description: desc,
      liveLink,
      githubLink: github,
      linkedinLink: linkedin,
      link: liveLink || github || linkedin,
      tags,
      updatedAt: serverTimestamp()
    });
    closeModal('edit-modal');
    showToast(`"${title}" updated!`, 'success');
  } catch (err) {
    showToast('Error updating: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
  }
});

document.getElementById('quick-add-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = document.getElementById('qa-title').value.trim();
  const url   = document.getElementById('qa-link').value.trim();
  const desc  = document.getElementById('qa-desc').value.trim();
  const tags  = document.getElementById('qa-tags').value.trim();
  const isGithub = /github\.com/i.test(url);

  showToast('Publishing project…', 'loading');
  try {
    await addDoc(collection(db, 'projects'), {
      title,
      description: desc || `Check out ${title}.`,
      liveLink: isGithub ? '' : url,
      githubLink: isGithub ? url : '',
      link: url,
      tags,
      createdAt: serverTimestamp()
    });
    showToast(`"${title}" published!`, 'success');
    e.target.reset();
  } catch (err) {
    showToast('Error: ' + err.message, 'error');
  }
});

// ==========================================
// ABOUT ME
// ==========================================
const defaultP1 = "Hi, I’m Deep Singh, proudly hailing from India, a land of rich heritage and endless possibilities. My educational journey began at St. Joseph's High School, followed by Shree L.R. Tiwari Junior College, where I discovered my passion for technology and innovation. I am currently pursuing B.Tech in Internet of Things (IoT) at Thakur College of Engineering and Technology, driven to create smart, connected solutions that make a meaningful impact.";
const defaultP2 = "I am passionate about technology, innovation, and problem-solving, and I love to explore new ideas, learn new skills, and challenge myself. I believe that curiosity fuels growth, and I am always eager to experiment, create, and push the boundaries of what’s possible in the world of tech.";

async function loadAbout() {
  const p1El = document.getElementById('about-p1');
  const p2El = document.getElementById('about-p2');
  const previewEl = document.getElementById('about-preview');

  try {
    const docSnap = await getDoc(doc(db, 'siteContent', 'about'));
    const data = docSnap.exists() ? docSnap.data() : { p1: defaultP1, p2: defaultP2 };
    p1El.value = data.p1 || defaultP1;
    p2El.value = data.p2 || defaultP2;
    previewEl.innerHTML = `<p style="margin-bottom:12px;">${escapeHtml(p1El.value)}</p><p>${escapeHtml(p2El.value)}</p>`;
  } catch (err) {
    p1El.value = defaultP1;
    p2El.value = defaultP2;
    previewEl.innerHTML = `<p style="margin-bottom:12px;">${escapeHtml(defaultP1)}</p><p>${escapeHtml(defaultP2)}</p>`;
  }
}

document.getElementById('save-about-btn')?.addEventListener('click', async () => {
  const p1 = document.getElementById('about-p1').value.trim();
  const p2 = document.getElementById('about-p2').value.trim();
  const btn = document.getElementById('save-about-btn');

  if (!p1) {
    showToast('Paragraph 1 cannot be empty.', 'error');
    return;
  }

  btn.disabled = true;
  showToast('Saving bio…', 'loading');
  try {
    await setDoc(doc(db, 'siteContent', 'about'), {
      p1,
      p2,
      updatedAt: serverTimestamp()
    });
    document.getElementById('about-preview').innerHTML =
      `<p style="margin-bottom:12px;">${escapeHtml(p1)}</p><p>${escapeHtml(p2)}</p>`;
    showToast('About Me saved!', 'success');
  } catch (err) {
    showToast('Error saving bio: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
  }
});

// ==========================================
// CONTACT DETAILS
// ==========================================
async function loadContactDetails() {
  try {
    const docSnap = await getDoc(doc(db, 'siteContent', 'contact'));
    const data = docSnap.exists() ? docSnap.data() : {
      email: 'deep2006deep@gmail.com',
      phone: '',
      linkedin: 'https://linkedin.com/in/deepsingh7208',
      github: 'https://github.com/singhdeep4',
      instagram: 'https://instagram.com/deep_2xx6'
    };
    document.getElementById('contact-email').value = data.email || '';
    document.getElementById('contact-phone').value = data.phone || '';
    document.getElementById('contact-linkedin').value = data.linkedin || '';
    document.getElementById('contact-github').value = data.github || '';
    document.getElementById('contact-instagram').value = data.instagram || '';
  } catch (err) {
    console.warn('Load contact note:', err.message);
  }
}

document.getElementById('contact-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('save-contact-btn');
  btn.disabled = true;
  showToast('Saving contact info…', 'loading');

  try {
    await setDoc(doc(db, 'siteContent', 'contact'), {
      email: document.getElementById('contact-email').value.trim(),
      phone: document.getElementById('contact-phone').value.trim(),
      linkedin: document.getElementById('contact-linkedin').value.trim(),
      github: document.getElementById('contact-github').value.trim(),
      instagram: document.getElementById('contact-instagram').value.trim(),
      updatedAt: serverTimestamp()
    });
    showToast('Contact details saved!', 'success');
  } catch (err) {
    showToast('Error saving: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
  }
});
