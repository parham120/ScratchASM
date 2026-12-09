// ========================================
// ScratchASM | app.js — نسخه 0.3
// ========================================

let STATE = {
  data: null,
  architecture: 'x86_64',
  workspace: [],
  nextId: 1,
};

// ========================================
// 1) بارگذاری و شروع
// ========================================
async function loadAndRender() {
  try {
    const response = await fetch('blocks.json');
    if (!response.ok) throw new Error(`خطا: ${response.status}`);

    const data = await response.json();
    STATE.data = data;
    STATE.architecture = data.settings?.architecture?.default || 'x86_64';

    renderCategories(data.categories);
    setupArchitecturePicker();
    updateCode();

    console.log('✅ ScratchASM آماده است');
  } catch (err) {
    showError(err.message);
    console.error(err);
  }
}

// ========================================
// 2) پنل بلوک‌ها
// ========================================
function renderCategories(categories) {
  const panel = document.getElementById('blocksPanel');
  panel.innerHTML = '';

  categories.forEach((cat) => {
    if (!cat || !Array.isArray(cat.blocks)) return;

    const title = document.createElement('div');
    title.className = 'category-title';
    title.textContent = cat.title || cat.id;
    title.style.setProperty('--cat-color', cat.color || '#4c97ff');
    panel.appendChild(title);

    cat.blocks.forEach((block) => {
      panel.appendChild(createPaletteBlock(cat, block));
    });
  });
}

function createPaletteBlock(cat, block) {
  const el = document.createElement('div');
  el.className = 'block-item';
  el.title = block.description || block.template;

  el.style.setProperty('--bg', cat.color);
  el.style.setProperty('--fg', cat.textColor || 'white');
  el.style.setProperty('--border', cat.borderColor || cat.color);

  const icon = document.createElement('span');
  icon.className = 'block-icon';
  icon.textContent = block.icon || '';
  el.appendChild(icon);

  const label = document.createElement('span');
  label.textContent = ' ' + templateToPreview(block.displayName || block.template);
  el.appendChild(label);

  el.addEventListener('click', () => {
    addBlockToWorkspace(cat.id, block.id);
  });

  return el;
}

// ========================================
// 3) اضافه کردن به workspace
// ========================================
function addBlockToWorkspace(catId, blockId) {
  const cat = STATE.data.categories.find((c) => c.id === catId);
  if (!cat || !Array.isArray(cat.blocks)) return;
  const block = cat.blocks.find((b) => b.id === blockId);
  if (!block) return;

  const values = {};
  (block.inputs || []).forEach((inp) => {
    values[inp.name] = inp.default || getDefaultForInput(inp);
  });

  // شماره‌گذاری خودکار برای {n}
  if (block.inputs?.some((i) => i.name === 'n')) {
    values['n'] = String(STATE.nextId);
  }

  const instance = {
    instanceId: 'b_' + STATE.nextId++,
    categoryId: catId,
    blockId: blockId,
    values: values,
    x: 40 + (STATE.workspace.length % 5) * 40,
    y: 80 + STATE.workspace.length * 60,
  };

  STATE.workspace.push(instance);
  renderWorkspace();
  updateCode();
}

// ========================================
// 4) رندر workspace
// ========================================
function renderWorkspace() {
  const workspace = document.getElementById('workspace');
  workspace.querySelectorAll('.floating-block').forEach((n) => n.remove());

  STATE.workspace.forEach((inst) => {
    const cat = STATE.data.categories.find((c) => c.id === inst.categoryId);
    const block = cat?.blocks.find((b) => b.id === inst.blockId);
    if (!cat || !block) return;

    const el = document.createElement('div');
    el.className = 'floating-block';
    el.style.setProperty('--bg', cat.color);
    el.style.setProperty('--fg', cat.textColor || 'white');
    el.style.setProperty('--border', cat.borderColor || cat.color);
    el.style.top = inst.y + 'px';
    el.style.right = inst.x + 'px';

    const icon = document.createElement('span');
    icon.className = 'block-icon';
    icon.textContent = block.icon || '';
    el.appendChild(icon);

    const parts = splitTemplate(block.displayName || block.template);
    parts.forEach((part) => {
      if (part.type === 'text') {
        el.appendChild(document.createTextNode(' ' + part.value + ' '));
      } else {
        const inp = block.inputs.find((i) => i.name === part.value);
        if (!inp) return;
        // فیلد n خودکار تولید میشه — نشونش نده
        if (inp.name === 'n') return;
        el.appendChild(createInputElement(inp, inst.values[inp.name], (val) => {
          inst.values[inp.name] = val;
          updateCode();
        }));
      }
    });

    const rm = document.createElement('button');
    rm.className = 'block-remove';
    rm.textContent = '×';
    rm.addEventListener('click', (e) => {
      e.stopPropagation();
      removeBlock(inst.instanceId);
    });
    el.appendChild(rm);

    workspace.appendChild(el);
  });
}

// ========================================
// 5) ساخت input ها
// ========================================
function createInputElement(inp, value, onChange) {
  // dropdown ها
  if (inp.type === 'register' || inp.type === 'register_or_value' || inp.type === 'choice') {
    const sel = document.createElement('select');
    sel.className = 'block-input';

    let options = [];
    if (inp.type === 'choice') options = inp.options || [];
    else if (inp.type === 'register') options = getRegisters();
    else if (inp.type === 'register_or_value') options = ['', ...getRegisters()];

    // حالت register_or_value: dropdown + input عددی
    if (inp.type === 'register_or_value') {
      options.forEach((opt) => {
        const o = document.createElement('option');
        o.value = opt;
        o.textContent = opt || '— مقدار دلخواه —';
        sel.appendChild(o);
      });

      const numInp = document.createElement('input');
      numInp.type = 'text';
      numInp.className = 'block-input';
      numInp.placeholder = 'مقدار';
      numInp.value = value || '';
      numInp.style.display = 'none';
      numInp.addEventListener('input', () => onChange(numInp.value));

      sel.addEventListener('change', () => {
        if (sel.value === '') {
          numInp.style.display = 'inline-block';
          onChange(numInp.value);
        } else {
          numInp.style.display = 'none';
          onChange(sel.value);
        }
      });

      if (getRegisters().includes(value)) {
        sel.value = value;
      } else {
        sel.value = '';
        numInp.style.display = 'inline-block';
        numInp.value = value || '';
      }

      const wrap = document.createElement('span');
      wrap.style.display = 'inline-flex';
      wrap.style.gap = '4px';
      wrap.appendChild(sel);
      wrap.appendChild(numInp);
      return wrap;
    }

    options.forEach((opt) => {
      const o = document.createElement('option');
      o.value = opt;
      o.textContent = opt;
      sel.appendChild(o);
    });
    sel.value = value || options[0] || '';
    sel.addEventListener('change', () => onChange(sel.value));
    return sel;
  }

  if (inp.type === 'label_ref') {
    const sel = document.createElement('select');
    sel.className = 'block-input';
    const labels = getLabels();
    if (labels.length === 0) {
      const o = document.createElement('option');
      o.value = '';
      o.textContent = '— لیبلی نیست —';
      sel.appendChild(o);
    } else {
      labels.forEach((lbl) => {
        const o = document.createElement('option');
        o.value = lbl;
        o.textContent = lbl;
        sel.appendChild(o);
      });
      sel.value = value || labels[0];
      sel.addEventListener('change', () => onChange(sel.value));
    }
    return sel;
  }

  // input متنی
  const textInp = document.createElement('input');
  textInp.type = 'text';
  textInp.className = 'block-input';
  textInp.value = value || '';
  textInp.addEventListener('input', () => onChange(textInp.value));
  return textInp;
}

// ========================================
// 6) حذف بلوک
// ========================================
function removeBlock(instanceId) {
  STATE.workspace = STATE.workspace.filter((b) => b.instanceId !== instanceId);
  renderWorkspace();
  updateCode();
}

// ========================================
// 7) تولید کد اسمبلی — نسخه اصلاح‌شده
// ========================================
function updateCode() {
  const out = document.getElementById('codeOutput');
  if (out) out.textContent = generateAssembly();
}

function generateAssembly() {
  if (STATE.workspace.length === 0) return '';

  const lines = [];
  const isBoot = STATE.workspace.some((b) => b.categoryId === 'bootloader');

  // هدر
  if (isBoot) {
    lines.push('; ScratchASM — Bootloader (16-bit real mode)');
    lines.push('; nasm -f bin boot.asm -o boot.bin');
  } else {
    lines.push(`; ScratchASM — ${STATE.architecture}`);
    lines.push('; nasm -f elf64 prog.asm -o prog.o');
  }
  lines.push('');

  // جدا کردن بلوک‌ها به سه بخش
  const headerBlocks = [];  // ORG, BITS, equ — اول
  const mainBlocks = [];    // کد اصلی — وسط
  const footerBlocks = [];  // تابع‌ها (autoAppend) — آخر
  const signatureBlocks = []; // امضا — آخرِ آخر

  STATE.workspace.forEach((inst) => {
    const cat = STATE.data.categories.find((c) => c.id === inst.categoryId);
    const block = cat?.blocks.find((b) => b.id === inst.blockId);
    if (!block) return;

    // فیلد autoAppend تعیین می‌کنه کجا بره
    if (block.autoAppend === true) {
      footerBlocks.push(inst);
    } else if (inst.blockId === 'boot_signature') {
      signatureBlocks.push(inst);
    } else if (['org', 'bits', 'define_const', 'section', 'global'].includes(inst.blockId)) {
      headerBlocks.push(inst);
    } else {
      mainBlocks.push(inst);
    }
  });

  // 1. header
  if (headerBlocks.length > 0) {
    headerBlocks.forEach((inst) => lines.push(renderBlockAsCode(inst)));
    lines.push('');
  }

  // 2. main
  if (mainBlocks.length > 0) {
    mainBlocks.forEach((inst) => lines.push(renderBlockAsCode(inst)));
  }

  // 3. footer (توابع)
  if (footerBlocks.length > 0) {
    lines.push('');
    lines.push('; === توابع کمکی ===');
    footerBlocks.forEach((inst) => lines.push(renderBlockAsCode(inst)));
  }

  // 4. signature
  if (signatureBlocks.length > 0) {
    lines.push('');
    signatureBlocks.forEach((inst) => lines.push(renderBlockAsCode(inst)));
  }

  return lines.join('\n');
}

function renderBlockAsCode(inst) {
  const cat = STATE.data.categories.find((c) => c.id === inst.categoryId);
  const block = cat?.blocks.find((b) => b.id === inst.blockId);
  if (!block) return '';

  let text = block.template;

  (block.inputs || []).forEach((inp) => {
    let val = inst.values[inp.name] ?? inp.default ?? '';
    if (val === '' && inp.type === 'register_or_value') val = '0';
    // 🆕 replaceAll به‌جای replace — همه‌ی تکرارها
    text = text.replaceAll(`{${inp.name}}`, val);
  });

  // indentation برای هر خط
  return text.split('\n').map((l) => '    ' + l).join('\n');
}

// ========================================
// 8) توابع کمکی
// ========================================
function getRegisters() {
  // از معماری فعلی استفاده کن، نه همه رو قاطی کن
  return STATE.data.registers?.[STATE.architecture] || [];
}

function getLabels() {
  const labels = [];
  STATE.workspace.forEach((inst) => {
    if (inst.blockId === 'label') {
      const name = inst.values.name;
      if (name && name.trim() !== '') labels.push(name);
    }
    // 🆕 print_string_inline یه label خودکار می‌سازه (msg_N)
    if (inst.blockId === 'print_string_inline') {
      const n = inst.values.n;
      if (n) labels.push('msg_' + n);
    }
  });
  return labels;
}

function templateToPreview(template) {
  return template.replace(/\{(\w+)\}/g, (_, name) => '‹' + name + '›');
}

function splitTemplate(template) {
  const parts = [];
  const regex = /\{(\w+)\}/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(template)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', value: template.slice(lastIndex, match.index) });
    }
    parts.push({ type: 'input', value: match[1] });
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < template.length) {
    parts.push({ type: 'text', value: template.slice(lastIndex) });
  }
  return parts;
}

function getDefaultForInput(inp) {
  if (inp.default !== undefined) return inp.default;
  if (inp.type === 'register') return getRegisters()[0] || '';
  if (inp.type === 'choice') return inp.options?.[0] || '';
  if (inp.type === 'label_ref') return getLabels()[0] || '';
  if (inp.type === 'register_or_value') return getRegisters()[0] || '';
  return '';
}

// ========================================
// 9) تنظیمات معماری
// ========================================
function setupArchitecturePicker() {
  const sel = document.getElementById('archSelect');
  if (!sel) return;

  const archs = STATE.data.settings?.architecture?.options || ['x86', 'x86_64'];
  archs.forEach((arch) => {
    const opt = document.createElement('option');
    opt.value = arch;
    opt.textContent = arch;
    if (arch === STATE.architecture) opt.selected = true;
    sel.appendChild(opt);
  });

  sel.addEventListener('change', () => {
    STATE.architecture = sel.value;
    renderWorkspace();
    updateCode();
  });
}

// ========================================
// 10) دکمه‌ها
// ========================================
function setupCopyButton() {
  const btn = document.getElementById('copy');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    const code = document.getElementById('codeOutput').textContent;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      const original = btn.textContent;
      btn.textContent = '✅ کپی شد!';
      setTimeout(() => { btn.textContent = original; }, 1500);
    } catch (err) {
      alert('کپی ناموفق بود: ' + err.message);
    }
  });
}

function setupClearButton() {
  const btn = document.getElementById('clearWorkspace');
  if (!btn) return;
  btn.addEventListener('click', () => {
    if (STATE.workspace.length === 0) return;
    if (!confirm('همه بلوک‌ها حذف شوند؟')) return;
    STATE.workspace = [];
    renderWorkspace();
    updateCode();
  });
}

// ========================================
// 11) خطا
// ========================================
function showError(message) {
  document.body.innerHTML = `
    <div class="error-box" style="font-family:sans-serif;direction:rtl;">
      <h2>❌ خطا در بارگذاری بلوک‌ها</h2>
      <p>${message}</p>
      <hr style="margin:12px 0;border:none;border-top:1px solid #ff6b6b;">
      <ul style="margin-right:20px;line-height:2;">
        <li>مطمئن شو <code>blocks.json</code> کنار <code>index.html</code> هست</li>
        <li>پروژه رو با سرور محلی اجرا کن: <code>python -m http.server 8000</code></li>
        <li>Console مرورگر (F12) رو چک کن</li>
      </ul>
    </div>
  `;
}

// ========================================
// اجرا
// ========================================
document.addEventListener('DOMContentLoaded', () => {
  setupCopyButton();
  setupClearButton();
  loadAndRender();
});
