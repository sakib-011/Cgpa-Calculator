/* =====================================================
   CGPA Studio – application logic
   Fully dynamic: semesters, courses, grading scale, pass mark,
   plus/minus grades, and a generic marks-based calculator.
   ===================================================== */

(function () {
    'use strict';

    /* ---------------- State ---------------- */
    let state = {
        passMark: 40,
        plusEnabled: false,
        scale: [], // [{grade, min, max, point}]
        semesters: [], // [{id, name, courses:[{id,name,credit,grade}]}]
        generic: []    // [{id,name,obtained,total,credit}]
    };

    let uid = 1;
    const nextId = () => uid++;

    /* ---------------- Default grading scales ---------------- */
    const PRESETS = {
        '4.0': [
            { grade: 'A', min: 80, max: 100, point: 4.0 },
            { grade: 'B', min: 70, max: 79.99, point: 3.0 },
            { grade: 'C', min: 60, max: 69.99, point: 2.0 },
            { grade: 'D', min: 50, max: 59.99, point: 1.0 },
            { grade: 'F', min: 0, max: 49.99, point: 0.0 }
        ],
        '4.0plus': [
            { grade: 'A+', min: 90, max: 100, point: 4.0 },
            { grade: 'A', min: 85, max: 89.99, point: 3.75 },
            { grade: 'A-', min: 80, max: 84.99, point: 3.5 },
            { grade: 'B+', min: 75, max: 79.99, point: 3.25 },
            { grade: 'B', min: 70, max: 74.99, point: 3.0 },
            { grade: 'B-', min: 65, max: 69.99, point: 2.75 },
            { grade: 'C+', min: 60, max: 64.99, point: 2.5 },
            { grade: 'C', min: 55, max: 59.99, point: 2.25 },
            { grade: 'D', min: 40, max: 54.99, point: 2.0 },
            { grade: 'F', min: 0, max: 39.99, point: 0.0 }
        ],
        '5.0': [
            { grade: 'A', min: 70, max: 100, point: 5.0 },
            { grade: 'B', min: 60, max: 69.99, point: 4.0 },
            { grade: 'C', min: 50, max: 59.99, point: 3.0 },
            { grade: 'D', min: 45, max: 49.99, point: 2.0 },
            { grade: 'E', min: 40, max: 44.99, point: 1.0 },
            { grade: 'F', min: 0, max: 39.99, point: 0.0 }
        ]
    };

    /* ---------------- DOM refs ---------------- */
    const $ = (sel, ctx) => (ctx || document).querySelector(sel);
    const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));

    const semesterContainer = $('#semesterContainer');
    const semesterTemplate = $('#semesterTemplate');
    const courseRowTemplate = $('#courseRowTemplate');
    const genericTemplate = $('#genericRowTemplate');
    const gradeScaleRowTemplate = $('#gradeScaleRowTemplate');
    const genericTbody = $('#genericTbody');
    const gradeScaleTbody = $('#gradeScaleTbody');

    /* ================= INIT ================= */
    function init() {
        applyPreset('4.0', false);
        addSemester();
        addGenericRow();
        bindGlobalEvents();
        renderGradeScaleTable();
        recalcAll();
    }

    /* ================= GRADING SCALE HELPERS ================= */
    function applyPreset(key, rerender) {
        state.scale = PRESETS[key] ? PRESETS[key].map(r => ({ ...r })) : [];
        if (rerender !== false) {
            renderGradeScaleTable();
            refreshAllGradeDropdowns();
            recalcAll();
        }
    }

    function sortedScale() {
        return [...state.scale].sort((a, b) => b.min - a.min);
    }

    function gradeForPercentage(pct) {
        if (pct < state.passMark) {
            // still try to find a matching 'F' style row, else default fail object
            const fail = state.scale.find(r => Number(r.point) === 0);
            return fail || { grade: 'F', min: 0, max: state.passMark, point: 0 };
        }
        const row = sortedScale().find(r => pct >= r.min && pct <= r.max);
        return row || sortedScale()[0];
    }

    function pointForGrade(gradeName) {
        const row = state.scale.find(r => r.grade === gradeName);
        return row ? Number(row.point) : 0;
    }

    /* ================= GRADE SCALE TABLE (settings drawer) ================= */
    function renderGradeScaleTable() {
        gradeScaleTbody.innerHTML = '';
        state.scale.forEach((row, idx) => {
            const node = gradeScaleRowTemplate.content.firstElementChild.cloneNode(true);
            node.dataset.index = idx;
            $('.gs-grade', node).value = row.grade;
            $('.gs-min', node).value = row.min;
            $('.gs-max', node).value = row.max;
            $('.gs-point', node).value = row.point;
            gradeScaleTbody.appendChild(node);
        });
    }

    function readGradeScaleTableIntoDraft() {
        return $$('.grade-scale-row', gradeScaleTbody).map(row => ({
            grade: $('.gs-grade', row).value.trim() || '—',
            min: parseFloat($('.gs-min', row).value) || 0,
            max: parseFloat($('.gs-max', row).value) || 0,
            point: parseFloat($('.gs-point', row).value) || 0
        }));
    }

    function addGradeRow() {
        const node = gradeScaleRowTemplate.content.firstElementChild.cloneNode(true);
        gradeScaleTbody.appendChild(node);
    }

    /* ================= GRADE DROPDOWNS (course rows) ================= */
    function buildGradeOptionsHtml() {
        return state.scale
            .map(r => `<option value="${r.grade}">${r.grade} (${r.point})</option>`)
            .join('');
    }

    function refreshAllGradeDropdowns() {
        const optionsHtml = buildGradeOptionsHtml();
        $$('.course-grade').forEach(sel => {
            const current = sel.value;
            sel.innerHTML = optionsHtml;
            if ([...sel.options].some(o => o.value === current)) sel.value = current;
        });
    }

    /* ================= SEMESTERS ================= */
    function addSemester() {
        const id = nextId();
        const semester = { id, name: `Semester ${state.semesters.length + 1}`, courses: [] };
        state.semesters.push(semester);

        const node = semesterTemplate.content.firstElementChild.cloneNode(true);
        node.dataset.semesterId = id;
        $('.semester-name', node).value = semester.name;
        semesterContainer.appendChild(node);

        addCourse(id); // start with one course row
        bindSemesterEvents(node, id);
        recalcAll();
    }

    function bindSemesterEvents(node, semId) {
        $('.semester-name', node).addEventListener('input', e => {
            const sem = state.semesters.find(s => s.id === semId);
            if (sem) sem.name = e.target.value;
        });
        $('.remove-semester-btn', node).addEventListener('click', () => {
            state.semesters = state.semesters.filter(s => s.id !== semId);
            node.remove();
            recalcAll();
        });
        $('.add-course-btn', node).addEventListener('click', () => addCourse(semId));
    }

    function addCourse(semId) {
        const sem = state.semesters.find(s => s.id === semId);
        if (!sem) return;
        const id = nextId();
        const defaultGrade = state.scale.length ? state.scale[0].grade : '';
        sem.courses.push({ id, name: '', credit: 3, grade: defaultGrade });

        const semNode = $(`.semester-card[data-semester-id="${semId}"]`);
        const tbody = $('.course-tbody', semNode);
        const row = courseRowTemplate.content.firstElementChild.cloneNode(true);
        row.dataset.courseId = id;

        const gradeSelect = $('.course-grade', row);
        gradeSelect.innerHTML = buildGradeOptionsHtml();
        if (defaultGrade) gradeSelect.value = defaultGrade;

        tbody.appendChild(row);
        bindCourseRowEvents(row, semId, id);
        recalcAll();
    }

    function bindCourseRowEvents(row, semId, courseId) {
        const sem = () => state.semesters.find(s => s.id === semId);
        const course = () => sem() && sem().courses.find(c => c.id === courseId);

        $('.course-name', row).addEventListener('input', e => {
            const c = course(); if (c) c.name = e.target.value;
        });
        $('.course-credit', row).addEventListener('input', e => {
            const c = course(); if (c) c.credit = parseFloat(e.target.value) || 0;
            recalcAll();
        });
        $('.course-grade', row).addEventListener('change', e => {
            const c = course(); if (c) c.grade = e.target.value;
            recalcAll();
        });
        $('.remove-course-btn', row).addEventListener('click', () => {
            const s = sem();
            if (s) s.courses = s.courses.filter(c => c.id !== courseId);
            row.remove();
            recalcAll();
        });
    }

    /* ================= GENERIC CALCULATOR ================= */
    function addGenericRow() {
        const id = nextId();
        state.generic.push({ id, name: '', obtained: 0, total: 100, credit: 3 });

        const row = genericTemplate.content.firstElementChild.cloneNode(true);
        row.dataset.rowId = id;
        genericTbody.appendChild(row);
        bindGenericRowEvents(row, id);
        recalcAll();
    }

    function bindGenericRowEvents(row, id) {
        const item = () => state.generic.find(g => g.id === id);
        $('.g-name', row).addEventListener('input', e => { const g = item(); if (g) g.name = e.target.value; });
        $('.g-obtained', row).addEventListener('input', e => { const g = item(); if (g) g.obtained = parseFloat(e.target.value) || 0; recalcAll(); });
        $('.g-total', row).addEventListener('input', e => { const g = item(); if (g) g.total = parseFloat(e.target.value) || 0; recalcAll(); });
        $('.g-credit', row).addEventListener('input', e => { const g = item(); if (g) g.credit = parseFloat(e.target.value) || 0; recalcAll(); });
        $('.remove-generic-btn', row).addEventListener('click', () => {
            state.generic = state.generic.filter(g => g.id !== id);
            row.remove();
            recalcAll();
        });
    }

    /* ================= CALCULATIONS ================= */
    function classify(cgpaOrPct, isPercentage) {
        // Simple, generic classification bands — informational only.
        const val = isPercentage ? cgpaOrPct : (cgpaOrPct / (state.scale[0] ? state.scale[0].point : 4)) * 100;
        if (val >= 80) return { label: 'Excellent', cls: 'pill-good' };
        if (val >= 65) return { label: 'Very Good', cls: 'pill-good' };
        if (val >= 50) return { label: 'Good', cls: 'pill-warn' };
        if (val >= state.passMark) return { label: 'Pass', cls: 'pill-warn' };
        return { label: 'Needs Improvement', cls: 'pill-bad' };
    }

    function recalcAll() {
        recalcSemesters();
        recalcGeneric();
    }

    function recalcSemesters() {
        let grandPoints = 0;
        let grandCredits = 0;

        state.semesters.forEach(sem => {
            const semNode = $(`.semester-card[data-semester-id="${sem.id}"]`);
            let semPoints = 0;
            let semCredits = 0;

            sem.courses.forEach(course => {
                const point = pointForGrade(course.grade);
                const credit = Number(course.credit) || 0;
                semPoints += point * credit;
                semCredits += credit;

                const row = semNode ? semNode.querySelector(`tr[data-course-id="${course.id}"]`) : null;
                if (row) $('.course-points', row).textContent = point.toFixed(2);
            });

            const semGpa = semCredits > 0 ? semPoints / semCredits : 0;
            if (semNode) $('.semester-gpa', semNode).textContent = semGpa.toFixed(2);

            grandPoints += semPoints;
            grandCredits += semCredits;
        });

        const cgpa = grandCredits > 0 ? grandPoints / grandCredits : 0;
        const maxPoint = state.scale.length ? Math.max(...state.scale.map(r => Number(r.point))) : 4;
        const pct = maxPoint > 0 ? (cgpa / maxPoint) * 100 : 0;

        $('#overallCgpa').textContent = cgpa.toFixed(2);
        $('#overallPercentage').textContent = pct.toFixed(1) + '%';
        $('#totalCredits').textContent = grandCredits;

        const info = classify(cgpa, false);
        const classEl = $('#overallClass');
        classEl.textContent = grandCredits > 0 ? info.label : '—';
        classEl.className = 'stat-value text-base sm:text-lg ' + (grandCredits > 0 ? info.cls : '');
    }

    function recalcGeneric() {
        let weightedObtained = 0;
        let weightedTotal = 0;
        let weightedPoints = 0;
        let totalCreditWeight = 0;

        $$('.generic-row', genericTbody).forEach(row => {
            const id = Number(row.dataset.rowId);
            const item = state.generic.find(g => g.id === id);
            if (!item) return;

            const obtained = Number(item.obtained) || 0;
            const total = Number(item.total) || 0;
            const credit = Number(item.credit) || 0;
            const pct = total > 0 ? (obtained / total) * 100 : 0;

            const gradeInfo = gradeForPercentage(pct);
            $('.g-grade', row).textContent = gradeInfo.grade;

            weightedObtained += obtained * credit;
            weightedTotal += total * credit;
            weightedPoints += gradeInfo.point * credit;
            totalCreditWeight += credit;
        });

        const overallPct = weightedTotal > 0 ? (weightedObtained / weightedTotal) * 100 : 0;
        const overallGpa = totalCreditWeight > 0 ? weightedPoints / totalCreditWeight : 0;

        $('#genericPercentage').textContent = overallPct.toFixed(1) + '%';
        $('#genericGpa').textContent = overallGpa.toFixed(2);

        const info = classify(overallPct, true);
        const resultEl = $('#genericResult');
        resultEl.textContent = totalCreditWeight > 0 ? info.label : '—';
        resultEl.className = 'stat-value text-base sm:text-lg ' + (totalCreditWeight > 0 ? info.cls : '');
    }

    /* ================= TABS ================= */
    function bindTabs() {
        $$('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                $$('.tab-btn').forEach(b => b.classList.remove('is-active'));
                btn.classList.add('is-active');
                const target = btn.dataset.tab;
                $('#panel-cgpa').classList.toggle('hidden', target !== 'cgpa');
                $('#panel-generic').classList.toggle('hidden', target !== 'generic');
            });
        });
    }

    /* ================= SETTINGS DRAWER ================= */
    function openDrawer() {
        $('#settingsOverlay').classList.remove('hidden');
        requestAnimationFrame(() => {
            $('#settingsOverlay').classList.add('is-open');
            $('#settingsDrawer').classList.add('is-open');
        });
    }
    function closeDrawer() {
        $('#settingsDrawer').classList.remove('is-open');
        $('#settingsOverlay').classList.remove('is-open');
        setTimeout(() => $('#settingsOverlay').classList.add('hidden'), 250);
    }

    function bindSettingsDrawer() {
        $('#settingsBtn').addEventListener('click', openDrawer);
        $('#closeSettingsBtn').addEventListener('click', closeDrawer);
        $('#settingsOverlay').addEventListener('click', closeDrawer);

        $('#scalePreset').addEventListener('change', e => {
            const val = e.target.value;
            if (val === 'custom') return; // keep current rows, let user edit freely
            applyPreset(val, false);
            renderGradeScaleTable();
        });

        $('#plusToggle').addEventListener('click', () => {
            state.plusEnabled = !state.plusEnabled;
            $('#plusToggle').classList.toggle('is-on', state.plusEnabled);
            $('#scalePreset').value = state.plusEnabled ? '4.0plus' : '4.0';
            applyPreset($('#scalePreset').value, false);
            renderGradeScaleTable();
        });

        $('#addGradeRowBtn').addEventListener('click', addGradeRow);

        gradeScaleTbody.addEventListener('click', e => {
            const btn = e.target.closest('.remove-grade-row-btn');
            if (!btn) return;
            btn.closest('tr').remove();
        });

        $('#applySettingsBtn').addEventListener('click', () => {
            state.passMark = parseFloat($('#passMark').value) || 0;
            state.scale = readGradeScaleTableIntoDraft();
            refreshAllGradeDropdowns();
            recalcAll();
            closeDrawer();
        });

        $('#resetSettingsBtn').addEventListener('click', () => {
            $('#scalePreset').value = '4.0';
            $('#passMark').value = 40;
            state.plusEnabled = false;
            $('#plusToggle').classList.remove('is-on');
            applyPreset('4.0', false);
            renderGradeScaleTable();
            recalcAll();
        });
    }

    /* ================= GLOBAL BINDINGS ================= */
    function bindGlobalEvents() {
        bindTabs();
        bindSettingsDrawer();
        $('#addSemesterBtn').addEventListener('click', addSemester);
        $('#addGenericRowBtn').addEventListener('click', addGenericRow);
    }

    document.addEventListener('DOMContentLoaded', init);
})();