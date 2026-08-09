// admin.js — Full Admin Dashboard Logic
import { auth, provider, db, storage } from "./firebase-config.js";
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
import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-storage.js";

// ==========================================
// ELEMENTS
// ==========================================
const loginScreen    = document.getElementById('login-screen');
const dashboardScreen = document.getElementById('dashboard-screen');
const loginBtn       = document.getElementById('login-btn');
const logoutBtn      = document.getElementById('logout-btn');
const loginError     = document.getElementById('login-error');
const userEmailDisplay = document.getElementById('user-email-display');
const statusToast    = document.getElementById('status-toast');

// ==========================================
// TOAST UTILITY
// ==========================================
let toastTimer = null;
function showToast(message, type = 'loading', duration = 4000) {
  if (toastTimer) clearTimeout(toastTimer);
  statusToast.className = `status-toast ${type}`;

  const icons = {
    loading: '<div class="spinner"></div>',
    success: '<i class="fas fa-check-circle"></i>',
    error:   '<i class="fas fa-exclamation-circle"></i>'
  };

  statusToast.innerHTML = `${icons[type] || ''} <span>${message}</span>`;
  statusToast.style.display = 'flex';

  if (type !== 'loading') {
    toastTimer = setTimeout(() => {
      statusToast.style.display = 'none';
    }, duration);
  }
}

function hideToast() {
  if (toastTimer) clearTimeout(toastTimer);
  statusToast.style.display = 'none';
}

// ==========================================
// AUTHENTICATION
// Default authorized admin emails (hardcoded fallback so owner can always log in)
const ALLOWED_ADMIN_EMAILS = [
  'deep2006deep@gmail.com'
];

onAuthStateChanged(auth, async (user) => {
  if (user) {
    const userEmail = (user.email || '').trim().toLowerCase();
    let isAdmin = ALLOWED_ADMIN_EMAILS.includes(userEmail);

    if (!isAdmin) {
      try {
        // Check if user is in the 'admins' Firestore collection
        const adminsSnap = await getDocs(collection(db, "admins"));
        adminsSnap.forEach((adminDoc) => {
          const data = adminDoc.data();
          if (data.email && data.email.trim().toLowerCase() === userEmail) {
            isAdmin = true;
          }
        });
      } catch (err) {
        console.warn("Could not read 'admins' Firestore collection, checking default list:", err.message);
      }
    }

    if (isAdmin) {
      showDashboard(user);
    } else {
      await signOut(auth);
      showLoginError(`Access Denied. "${user.email}" is not an authorized admin.`);
    }
  } else {
    showLoginScreen();
  }
});

function showDashboard(user) {
  loginScreen.style.display = 'none';
  dashboardScreen.style.display = 'block';
  userEmailDisplay.textContent = user.email;
  // Set avatar initial
  document.getElementById('user-avatar').textContent = user.email[0].toUpperCase();

  // Load all data
  loadProjects();
  loadSkills();
  loadAbout();
  loadContactDetails();
}

function showLoginScreen() {
  loginScreen.style.display = 'flex';
  dashboardScreen.style.display = 'none';
}

function showLoginError(msg) {
  loginError.textContent = msg;
  loginError.style.display = 'block';
}

// ==========================================
// LOGIN BUTTON — uses POPUP (not redirect)
// ==========================================
loginBtn.addEventListener('click', async () => {
  loginBtn.disabled = true;
  loginBtn.innerHTML = '<div class="spinner" style="width:18px;height:18px;border:2px solid rgba(255,255,255,0.3);border-top-color:#fff;border-radius:50%;animation:spin 0.7s linear infinite;"></div> Signing in...';
  loginError.style.display = 'none';

  try {
    await signInWithPopup(auth, provider);
    // onAuthStateChanged will handle the rest
  } catch (err) {
    console.error("Login error:", err);
    let msg = "Login failed. Please try again.";
    if (err.code === 'auth/popup-blocked') {
      msg = "Popup was blocked. Please allow popups for this site and try again.";
    } else if (err.code === 'auth/popup-closed-by-user') {
      msg = "Sign-in was cancelled. Please try again.";
    } else if (err.code === 'auth/unauthorized-domain') {
      msg = "This domain is not authorized in Firebase. Add it in Firebase Console → Authentication → Authorized Domains.";
    }
    showLoginError(msg);
    loginBtn.disabled = false;
    loginBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="#fff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#fff" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#fff" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#fff" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg> Sign in with Google`;
  }
});

// ==========================================
// LOGOUT
// ==========================================
logoutBtn.addEventListener('click', async () => {
  await signOut(auth);
  showToast("Logged out successfully.", "success");
});

// ==========================================
// LOAD PROJECTS (real-time)
// ==========================================
// Cache projects by ID for quick editing access
const projectsCache = {};
const skillsCache = {};

const defaultSkills = [
  { title: 'HTML5 & CSS3', category: 'frontend', iconClass: 'fab fa-html5', tags: 'HTML,CSS,HTML5,CSS3' },
  { title: 'JavaScript (ES6+)', category: 'frontend', iconClass: 'fab fa-js-square', tags: 'JavaScript,ES6,JS' },
  { title: 'React.js', category: 'frontend', iconClass: 'fab fa-react', tags: 'React,React.js,JSX' },
  { title: 'Node.js & Express', category: 'backend', iconClass: 'fab fa-node-js', tags: 'Node.js,Express,Node' },
  { title: 'Firebase & Firestore', category: 'backend', iconClass: 'fas fa-fire', tags: 'Firebase,Firestore,Google' },
  { title: 'SQL & MongoDB', category: 'backend', iconClass: 'fas fa-database', tags: 'SQL,MongoDB,Database' },
  { title: 'Python', category: 'iot', iconClass: 'fab fa-python', tags: 'Python' },
  { title: 'Internet of Things (IoT)', category: 'iot', iconClass: 'fas fa-microchip', tags: 'IoT,Internet of Things' },
  { title: 'Git & GitHub', category: 'tools', iconClass: 'fab fa-git-alt', tags: 'Git,GitHub,Version Control' },
  { title: 'Vite & Modern Tooling', category: 'tools', iconClass: 'fas fa-cloud', tags: 'Vite,Tooling,Build' }
];

async function importDefaultSkills() {
  if (!confirm('Import default skill definitions into Firestore? This will add them only once.')) return;

  showToast('Importing default skills...', 'loading');

  try {
    const existingTitles = Object.values(skillsCache).map(skill => (skill.title || '').trim().toLowerCase());
    const additions = defaultSkills.filter(skill => !existingTitles.includes((skill.title || '').trim().toLowerCase()));

    if (!additions.length) {
      showToast('Default skills are already present.', 'success');
      return;
    }

    for (const skill of additions) {
      await addDoc(collection(db, 'skills'), {
        title: skill.title,
        category: skill.category,
        iconClass: skill.iconClass,
        tags: skill.tags,
        createdAt: serverTimestamp()
      });
    }

    showToast('Default skills imported successfully.', 'success');
  } catch (err) {
    console.error('Import default skills error:', err);
    showToast('Error importing default skills: ' + err.message, 'error');
  }
}

function loadProjects() {
  const listEl = document.getElementById('admin-project-list');
  const countBadge = document.getElementById('projects-count');
  const statEl = document.getElementById('stat-projects');

  const q = query(collection(db, "projects"), orderBy("createdAt", "desc"));

  onSnapshot(q, (snapshot) => {
    const count = snapshot.size;
    countBadge.textContent = count;
    if (statEl) statEl.textContent = count;

    listEl.innerHTML = '';

    if (snapshot.empty) {
      listEl.innerHTML = `
        <div class="empty-state">
          <i class="fas fa-folder-open"></i>
          <p>No projects yet. Add your first one above!</p>
        </div>`;
      return;
    }

    snapshot.forEach((docSnap) => {
      const proj = docSnap.data();
      const id = docSnap.id;
      projectsCache[id] = proj;

      const item = document.createElement('div');
      item.className = 'project-item';

      const tagsHtml = proj.tags
        ? `<span style="color:var(--accent-light); font-size:0.75rem;">${escapeHtml(proj.tags)}</span>`
        : '';

      item.innerHTML = `
        <div style="width:36px; height:36px; border-radius:8px; background:rgba(124,58,237,0.2); border:1px solid rgba(124,58,237,0.3); display:flex; align-items:center; justify-content:center; color:var(--accent-light); flex-shrink:0;">
          <i class="fas fa-folder"></i>
        </div>
        <div class="project-item-info">
          <strong>${escapeHtml(proj.title)}</strong>
          <span>${proj.link ? escapeHtml(proj.link) : 'No link provided'}</span>
          ${tagsHtml}
        </div>
        <div class="project-item-actions">
          ${proj.link ? `<a href="${escapeHtml(proj.link)}" target="_blank" class="btn btn-ghost btn-sm" title="View Project"><i class="fas fa-external-link-alt"></i></a>` : ''}
          <button class="btn btn-ghost btn-sm" onclick="openEditModal('${id}')" title="Edit Project">
            <i class="fas fa-edit"></i> Edit
          </button>
          <button class="btn btn-danger btn-sm" onclick="deleteProject('${id}', '${escapeHtml(proj.title)}')" title="Delete">
            <i class="fas fa-trash"></i>
          </button>
        </div>
      `;
      listEl.appendChild(item);
    });
  }, (err) => {
    console.error("Error loading projects:", err);
    showToast("Error loading projects: " + err.message, "error");
  });
}

function loadSkills() {
  const listEl = document.getElementById('admin-skill-list');
  const countBadge = document.getElementById('skills-count');

  const q = query(collection(db, "skills"), orderBy("createdAt", "desc"));

  onSnapshot(q, (snapshot) => {
    const count = snapshot.size;
    countBadge.textContent = count;

    listEl.innerHTML = '';

    if (snapshot.empty) {
      listEl.innerHTML = `
        <div class="empty-state">
          <i class="fas fa-lightbulb"></i>
          <p>No skills yet. Add your first one above!</p>
        </div>`;
      return;
    }

    snapshot.forEach((docSnap) => {
      const skill = docSnap.data();
      const id = docSnap.id;
      skillsCache[id] = skill;

      const tagsHtml = skill.tags
        ? `<span style="color:var(--accent-light); font-size:0.75rem;">${escapeHtml(skill.tags)}</span>`
        : '';

      const categoryLabel = skill.category ? escapeHtml(skill.category.replace(/frontend/i, 'Frontend').replace(/backend/i, 'Backend & DB').replace(/iot/i, 'AI & IoT').replace(/tools/i, 'Tools & Cloud')) : 'Uncategorized';

      const item = document.createElement('div');
      item.className = 'project-item';
      item.innerHTML = `
        <div style="width:36px; height:36px; border-radius:8px; background:rgba(59,130,246,0.15); border:1px solid rgba(59,130,246,0.3); display:flex; align-items:center; justify-content:center; color:var(--accent); flex-shrink:0;">
          <i class="${escapeHtml(skill.iconClass || 'fas fa-lightbulb')}"></i>
        </div>
        <div class="project-item-info">
          <strong>${escapeHtml(skill.title)}</strong>
          <span>${categoryLabel}</span>
          ${tagsHtml}
        </div>
        <div class="project-item-actions">
          <button class="btn btn-danger btn-sm" onclick="deleteSkill('${id}', '${escapeHtml(skill.title)}')" title="Delete Skill">
            <i class="fas fa-trash"></i>
          </button>
        </div>
      `;
      listEl.appendChild(item);
    });
  }, (err) => {
    console.error("Error loading skills:", err);
    showToast("Error loading skills: " + err.message, "error");
  });
}

// ==========================================
// ADD SKILL
// ==========================================
document.getElementById('skill-form').addEventListener('submit', async (e) => {
  e.preventDefault();

  const title = document.getElementById('skill-name').value.trim();
  const category = document.getElementById('skill-category').value;
  const iconClass = document.getElementById('skill-icon').value.trim();
  const tags = document.getElementById('skill-tags').value.trim();
  const addBtn = document.getElementById('skill-add-btn');

  if (!title || !category) {
    showToast('Skill name and category are required.', 'error');
    return;
  }

  addBtn.disabled = true;
  showToast('Saving skill...', 'loading');

  try {
    await addDoc(collection(db, 'skills'), {
      title,
      category,
      iconClass,
      tags,
      createdAt: serverTimestamp()
    });

    showToast(`Skill "${title}" added successfully!`, 'success');
    e.target.reset();
  } catch (err) {
    console.error('Add skill error:', err);
    showToast('Error adding skill: ' + err.message, 'error');
  } finally {
    addBtn.disabled = false;
  }
});

document.getElementById('import-default-skills')?.addEventListener('click', importDefaultSkills);

// ==========================================
// ADD PROJECT (Upload Form)
// ==========================================
document.getElementById('upload-form').addEventListener('submit', async (e) => {
  e.preventDefault();

  const title    = document.getElementById('proj-title').value.trim();
  const desc     = document.getElementById('proj-desc').value.trim();
  const github   = document.getElementById('proj-github').value.trim();
  const linkedin = document.getElementById('proj-linkedin').value.trim();
  const tags     = document.getElementById('proj-tags').value.trim();
  const submitBtn = document.getElementById('submit-btn');

  submitBtn.disabled = true;
  showToast("Saving project...", "loading");

  try {
    await addDoc(collection(db, "projects"), {
      title,
      description: desc,
      githubLink: github,
      linkedinLink: linkedin,
      link: github || linkedin,
      tags,
      createdAt: serverTimestamp()
    });

    showToast(`"${title}" added successfully! 🎉`, "success");
    e.target.reset();

  } catch (err) {
    console.error("Upload error:", err);
    showToast("Error: " + err.message, "error");
  } finally {
    submitBtn.disabled = false;
  }
});

// ==========================================
// QUICK ADD FORM
// ==========================================
document.getElementById('quick-add-form').addEventListener('submit', async (e) => {
  e.preventDefault();

  const title = document.getElementById('qa-title').value.trim();
  const link  = document.getElementById('qa-link').value.trim();
  const desc  = document.getElementById('qa-desc').value.trim();
  const tags  = document.getElementById('qa-tags').value.trim();

  showToast("Adding project...", "loading");

  try {
    await addDoc(collection(db, "projects"), {
      title,
      description: desc || `Check out ${title} on GitHub.`,
      link,
      tags,
      imageUrl: '',
      createdAt: serverTimestamp()
    });

    showToast(`"${title}" added! Check Projects tab. 🚀`, "success");
    e.target.reset();

  } catch (err) {
    console.error("Quick add error:", err);
    showToast("Error: " + err.message, "error");
  }
});

// ==========================================
// EDIT PROJECT MODAL LOGIC
// ==========================================
window.openEditModal = (id) => {
  const proj = projectsCache[id];
  if (!proj) return;

  document.getElementById('edit-proj-id').value = id;
  document.getElementById('edit-proj-title').value = proj.title || '';
  document.getElementById('edit-proj-github').value = proj.githubLink || proj.link || '';
  document.getElementById('edit-proj-linkedin').value = proj.linkedinLink || '';
  document.getElementById('edit-proj-desc').value = proj.description || '';
  document.getElementById('edit-proj-tags').value = proj.tags || '';

  const modal = document.getElementById('edit-modal');
  if (modal) modal.style.display = 'flex';
};

document.getElementById('edit-project-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();

  const id       = document.getElementById('edit-proj-id').value;
  const title    = document.getElementById('edit-proj-title').value.trim();
  const github   = document.getElementById('edit-proj-github').value.trim();
  const linkedin = document.getElementById('edit-proj-linkedin').value.trim();
  const desc     = document.getElementById('edit-proj-desc').value.trim();
  const tags     = document.getElementById('edit-proj-tags').value.trim();
  const saveBtn  = document.getElementById('edit-save-btn');

  if (!id) return;

  saveBtn.disabled = true;
  showToast("Updating project...", "loading");

  try {
    await updateDoc(doc(db, "projects", id), {
      title,
      description: desc,
      githubLink: github,
      linkedinLink: linkedin,
      link: github || linkedin,
      tags,
      updatedAt: serverTimestamp()
    });

    showToast(`"${title}" updated successfully! 🎉`, "success");
    if (window.closeEditModal) window.closeEditModal();

  } catch (err) {
    console.error("Edit error:", err);
    showToast("Error updating: " + err.message, "error");
  } finally {
    saveBtn.disabled = false;
  }
});

// ==========================================
// DELETE PROJECT
// ==========================================
window.deleteProject = async (projectId, title) => {
  if (!confirm(`Delete "${title}"? This cannot be undone.`)) return;

  showToast("Deleting project...", "loading");

  try {
    await deleteDoc(doc(db, "projects", projectId));
    showToast(`"${title}" deleted successfully.`, "success");
  } catch (err) {
    console.error("Delete error:", err);
    showToast("Error deleting: " + err.message, "error");
  }
};

window.deleteSkill = async (skillId, title) => {
  if (!confirm(`Delete skill "${title}"? This cannot be undone.`)) return;

  showToast('Deleting skill...', 'loading');

  try {
    await deleteDoc(doc(db, 'skills', skillId));
    showToast(`Skill "${title}" deleted successfully.`, 'success');
  } catch (err) {
    console.error('Delete skill error:', err);
    showToast('Error deleting skill: ' + err.message, 'error');
  }
};

// ==========================================
// ABOUT ME — Load & Save
// ==========================================
async function loadAbout() {
  try {
    const docSnap = await getDoc(doc(db, "siteContent", "about"));
    const p1El = document.getElementById('about-p1');
    const p2El = document.getElementById('about-p2');
    const previewEl = document.getElementById('about-preview');

    if (docSnap.exists()) {
      const data = docSnap.data();
      p1El.value = data.p1 || '';
      p2El.value = data.p2 || '';
      previewEl.innerHTML = `<p style="margin-bottom:12px;">${escapeHtml(data.p1 || '')}</p><p>${escapeHtml(data.p2 || '')}</p>`;
    } else {
      // Load current text from index.html as default
      p1El.value = "Hi, I'm Deep Singh, proudly hailing from India, a land of rich heritage and endless possibilities. My educational journey began at St. Joseph's High School, followed by Shree L.R. Tiwari Junior College, where I discovered my passion for technology and innovation. I am currently pursuing B.Tech in Internet of Things (IoT) at Thakur College of Engineering and Technology, driven to create smart, connected solutions that make a meaningful impact.";
      p2El.value = "I am passionate about technology, innovation, and problem-solving, and I love to explore new ideas, learn new skills, and challenge myself. I believe that curiosity fuels growth, and I am always in eager to do experiment, create, and push the boundaries of what's possible in the world of tech.";
      previewEl.textContent = "No custom about text saved yet. Edit above and save.";
    }
  } catch (err) {
    console.warn("Load about note:", err.message);
    document.getElementById('about-p1').value = "Hi, I'm Deep Singh, proudly hailing from India, a land of rich heritage and endless possibilities. My educational journey began at St. Joseph's High School, followed by Shree L.R. Tiwari Junior College, where I discovered my passion for technology and innovation. I am currently pursuing B.Tech in Internet of Things (IoT) at Thakur College of Engineering and Technology, driven to create smart, connected solutions that make a meaningful impact.";
    document.getElementById('about-p2').value = "I am passionate about technology, innovation, and problem-solving, and I love to explore new ideas, learn new skills, and challenge myself. I believe that curiosity fuels growth, and I am always in eager to do experiment, create, and push the boundaries of what's possible in the world of tech.";
  }
}

window.saveAbout = async () => {
  const p1 = document.getElementById('about-p1').value.trim();
  const p2 = document.getElementById('about-p2').value.trim();
  const saveBtn = document.getElementById('save-about-btn');

  if (!p1) {
    showToast("Paragraph 1 cannot be empty.", "error");
    return;
  }

  saveBtn.disabled = true;
  showToast("Saving bio...", "loading");

  try {
    await setDoc(doc(db, "siteContent", "about"), {
      p1,
      p2,
      updatedAt: serverTimestamp()
    });

    document.getElementById('about-preview').innerHTML =
      `<p style="margin-bottom:12px;">${escapeHtml(p1)}</p><p>${escapeHtml(p2)}</p>`;

    showToast("About Me saved! 🎉", "success");
  } catch (err) {
    console.error("Save about error:", err);
    showToast("Error saving: Update Firestore Rules in Firebase Console.", "error");
  } finally {
    saveBtn.disabled = false;
  }
};

// ==========================================
// CONTACT DETAILS — Load & Save
// ==========================================
async function loadContactDetails() {
  try {
    const docSnap = await getDoc(doc(db, "siteContent", "contact"));
    if (docSnap.exists()) {
      const data = docSnap.data();
      document.getElementById('contact-email').value = data.email || '';
      document.getElementById('contact-phone').value = data.phone || '';
      document.getElementById('contact-linkedin').value = data.linkedin || '';
      document.getElementById('contact-github').value = data.github || '';
      document.getElementById('contact-instagram').value = data.instagram || '';
    } else {
      document.getElementById('contact-email').value = 'deep2006deep@gmail.com';
      document.getElementById('contact-phone').value = '';
      document.getElementById('contact-linkedin').value = 'https://linkedin.com/in/deepsingh7208';
      document.getElementById('contact-github').value = 'https://github.com/singhdeep4';
      document.getElementById('contact-instagram').value = 'https://instagram.com/deep_2xx6';
    }
  } catch (err) {
    console.warn("Load contact note:", err.message);
    document.getElementById('contact-email').value = 'deep2006deep@gmail.com';
    document.getElementById('contact-phone').value = '';
    document.getElementById('contact-linkedin').value = 'https://linkedin.com/in/deepsingh7208';
    document.getElementById('contact-github').value = 'https://github.com/singhdeep4';
    document.getElementById('contact-instagram').value = 'https://instagram.com/deep_2xx6';
  }
}

document.getElementById('contact-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();

  const email = document.getElementById('contact-email').value.trim();
  const phone = document.getElementById('contact-phone').value.trim();
  const linkedin = document.getElementById('contact-linkedin').value.trim();
  const github = document.getElementById('contact-github').value.trim();
  const instagram = document.getElementById('contact-instagram').value.trim();
  const saveBtn = document.getElementById('save-contact-btn');

  saveBtn.disabled = true;
  showToast("Saving contact info...", "loading");

  try {
    await setDoc(doc(db, "siteContent", "contact"), {
      email,
      phone,
      linkedin,
      github,
      instagram,
      updatedAt: serverTimestamp()
    });

    showToast("Contact details saved! 🎉", "success");
  } catch (err) {
    console.error("Save contact details error:", err);
    showToast("Error saving: " + err.message, "error");
  } finally {
    saveBtn.disabled = false;
  }
});

// ==========================================
// UTILITY — XSS safe HTML escaping
// ==========================================
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
