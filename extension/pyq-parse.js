/* PYQ test-result parsers, shared by the PYQ app and the browser extension.
   They only read the page you have open; nothing is sent anywhere. */
var PYQParse = (function () {
  const T = (el) => (el ? (el.textContent || "").replace(/\s+/g, " ").trim() : "");
  const num = (s) => { const m = String(s || "").replace(/,/g, "").match(/-?\d+(?:\.\d+)?/); return m ? m[0] : ""; };
  const SUBJ = [
    [/theory of computation|\btoc\b/i, "Theory of Computation"],
    [/compiler/i, "Compiler Design"],
    [/computer organi[sz]ation|\bcoa\b|\bco\b/i, "Computer Organization"],
    [/operating system/i, "Operating Systems"],
    [/computer network|\bcn\b/i, "Computer Networks"],
    [/database|dbms/i, "DBMS"],
    [/digital logic/i, "Digital Logic"],
    [/discrete/i, "Discrete Mathematics"],
    [/engineering math/i, "Engineering Mathematics"],
    [/general aptitude|aptitude/i, "Aptitude"],
    [/programming and data structure/i, "Data Structures"],
    [/data structure/i, "Data Structures"],
    [/algorithm/i, "Algorithms"],
    [/\bc programming|programming in c|\bc language/i, "C Programming"],
  ];
  const cleanText = (el) => {
    if (!el) return "";
    const c = el.cloneNode(true);
    c.querySelectorAll("script, style, .MathJax_Preview, .MJX_Assistive_MathML, mjx-assistive-mml").forEach(x => x.remove());
    return T(c);
  };
  const subjectOf = (s) => { for (const [re, v] of SUBJ) if (re.test(s || "")) return v; return ""; };

  /* "GO Classes Test Series | Data Structures | Topic Wise Test 4" -> catalog name, type, subject */
  function classifyGo(name) {
    const parts = String(name).split("|").map(s => s.trim());
    const subjPart = parts.length >= 3 ? parts[1] : "";
    const last = parts[parts.length - 1] || name;
    const subject = subjectOf(subjPart) || subjectOf(last);
    let m;
    if ((m = last.match(/topic\s*wise\s*test\s*(\d+)/i)) && subject) return { type: "topic", subject, catalogName: `${subject} Topic Test ${+m[1]}` };
    if ((m = last.match(/subject\s*wise\s*test\s*(\d+)/i)) && subject) return { type: "subject", subject, catalogName: `${subject} Subject Test ${+m[1]}` };
    if ((m = name.match(/aptitude\s*test\s*(\d+)/i))) return { type: "aptitude", subject: "Aptitude", catalogName: `Aptitude Test ${+m[1]}` };
    if ((m = name.match(/mixed[^\d]*(\d+)/i))) return { type: "mixed", subject: "Mixed", catalogName: `Mixed Test ${+m[1]}` };
    if ((m = name.match(/(?:full\s*length|mock)[^\d]*(\d+)/i))) return { type: "full", subject: "Mixed", catalogName: `Full-Length Mock ${+m[1]}` };
    if (/rapid/i.test(name)) return { type: "rapid", subject: subject || "Mixed", catalogName: null };
    return { type: subject ? "subject" : "other", subject: subject || "Mixed", catalogName: null };
  }

  /* "GATE 2026-Topicwise Test-7 (Databases-1)" etc. */
  function classifyMadeEasy(name) {
    const s = String(name);
    let m;
    if ((m = s.match(/topic\s*wise\s*test\s*-?\s*(\d+)/i))) return { type: "topic", subject: subjectOf(s), n: +m[1] };
    if ((m = s.match(/subject\s*wise\s*test\s*-?\s*(\d+)/i))) return { type: "subject", subject: subjectOf(s), n: +m[1] };
    if ((m = s.match(/full\s*syllabus\s*test\s*-?\s*(\d+)/i))) return { type: "full", subject: "Mixed", n: +m[1] };
    if ((m = s.match(/mock\s*test\s*-?\s*(\d+)/i))) return { type: "full", subject: "Mixed", n: +m[1] };
    if (/demo\s*test/i.test(s)) return { type: "full", subject: "Mixed", n: 0, demo: true };
    return { type: subjectOf(s) ? "subject" : "other", subject: subjectOf(s) || "Mixed" };
  }

  /* gateoverflow.in/quiz/results.php : a GO Classes (or GO) test result */
  function goResults(doc, url) {
    const sum = doc.querySelector(".exam_summary");
    if (!sum) return null;
    const a = sum.querySelector(".exam_name a") || sum.querySelector(".exam_name h2");
    let name = T(a).replace(/^exam summary\s*\(/i, "").replace(/\)\s*$/, "");
    const examId = ((a && a.getAttribute && a.getAttribute("href")) || "").match(/exam\/(\d+)/);
    const item = (cls) => T(sum.querySelector(`.${cls} .exam_num_item`));
    const qs = [];
    doc.querySelectorAll(".res_question").forEach((q, i) => {
      const meta = (c) => T(q.querySelector(c));
      const statusEl = q.querySelector(".res_status");
      const cls = statusEl ? statusEl.className : "";
      const status = /incorrect|wrong/.test(cls) ? "wrong" : /not_attempted|skip/.test(cls) ? "skipped" : /correct/.test(cls) ? "correct" : "";
      const sec = q.closest(".res_section");
      const diffEl = q.querySelector("[class*='diff-']");
      const pid = q.getAttribute("data-postid") || "";
      qs.push({
        n: num(meta(".res_qs_num")) || String(i + 1),
        section: sec ? T(sec.querySelector("h2")) : "",
        type: meta(".res_qs_type"),
        award: num(meta(".res_qs_marks")), penalty: num(meta(".res_qs_penalty")),
        subject: meta(".res_qs_category"),
        difficulty: T(diffEl),
        yours: meta(".user_solution").replace(/^your answer:\s*/i, ""),
        answer: meta(".correct_solution").replace(/^correct answer:\s*/i, ""),
        status,
        time: meta(".res_qs_time_taken").replace(/^time taken:\s*/i, ""),
        text: cleanText(q.querySelector(".res_question_text")).slice(0, 220),
        link: /^\d+$/.test(pid) ? `https://gateoverflow.in/${pid}` : "",
      });
    });
    // marks per subject, from the questions
    const split = new Map();
    for (const q of qs) {
      const k = subjectOf(q.subject) || subjectOf(q.section) || q.subject || "Other";
      const e = split.get(k) || { subject: k, score: 0, total: 0 };
      const aw = parseFloat(q.award) || 0, pen = parseFloat(q.penalty) || 0;
      e.total += aw; e.score += q.status === "correct" ? aw : q.status === "wrong" ? -pen : 0;
      split.set(k, e);
    }
    const cl = classifyGo(name);
    return {
      source: name.toLowerCase().includes("go classes") ? "GO Classes" : "GATE Overflow",
      externalId: examId ? "go:" + examId[1] : "",
      name, ...cl,
      score: item("exam_result_marks"), total: item("exam_total_marks"),
      correct: item("exam_num_correct"), wrong: item("exam_num_incorrect"),
      attempted: item("exam_num_attempted"), penalty: item("exam_penalty_marks"),
      questionsCount: item("exam_num_qs"),
      time: T(sum.querySelector(".exam_time_taken .exam_min_duration")) || T(sum.querySelector(".exam_time_taken")).replace(/^time taken:\s*/i, ""),
      split: Array.from(split.values()).map(e => ({ subject: e.subject, score: Math.round(e.score * 100) / 100, total: e.total })),
      questions: qs,
      url: url || "",
    };
  }

  /* gateoverflow.in/exam/<id>/... : the exam page shows your rank and the averages */
  function goExam(doc, url) {
    const m = (url || "").match(/gateoverflow\.in\/exam\/(\d+)/);
    const rankEl = doc.querySelector(".ec-result-rank strong");
    if (!m) return null;
    if (!rankEl) {
      /* Not taken yet: only remember where the test lives. */
      const t0 = T(doc.querySelector("h1")) || doc.title.replace(/\s*-\s*GATE Overflow.*$/i, "");
      return t0 ? { linkOnly: true, source: "GO Classes", name: t0, url: "https://gateoverflow.in/exam/" + m[1] } : null;
    }
    const stat = (label) => {
      for (const row of doc.querySelectorAll(".ec-stat-row")) if (T(row.querySelector("dt")).toLowerCase().startsWith(label)) return num(T(row.querySelector("dd")));
      return "";
    };
    const marks = T(doc.querySelector(".ec-result-marks strong"));
    const title = T(doc.querySelector("h1")) || doc.title.replace(/\s*-\s*GATE Overflow.*$/i, "");
    const [rank, of] = T(rankEl).split("/").map(s => s.trim());
    return {
      externalId: "go:" + m[1], name: title, source: /go\s*classes/i.test(title) ? "GO Classes" : "GATE Overflow",
      rank, rankOf: of || "",
      score: marks.split("/")[0] ? num(marks.split("/")[0]) : "", total: marks.split("/")[1] ? num(marks.split("/")[1]) : "",
      takes: stat("total takes"), avg: stat("avg"), highest: stat("highest"), top10: stat("top 10"),
      url: url || "",
    };
  }

  /* Any other result page (Made Easy and the rest): read the visible text. */
  function generic(text, title) {
    const s = String(text || "").replace(/ /g, " ").replace(/(\d),(\d{3})/g, "$1$2");
    const out = {};
    const grab = (labels, tail) => {
      for (const lb of labels) {
        const m = s.match(new RegExp(lb + "[^\\d\\-]{0,25}(-?\\d+(?:\\.\\d+)?)" + (tail || ""), "i"));
        if (m) return m;
      }
      return null;
    };
    let m = grab(["marks obtained", "your score", "total score", "net score", "marks scored", "net marks", "score"], "(?:\\s*(?:/|out of)\\s*(\\d+(?:\\.\\d+)?))?");
    if (m) { out.score = m[1]; if (m[2]) out.total = m[2]; }
    if (!out.total) { const t = grab(["maximum marks", "max\\.? marks", "total marks", "out of"]); if (t && Number(t[1]) >= (Number(out.score) || 0)) out.total = t[1]; }
    let r = grab(["all india rank", "\\bair\\b", "overall rank", "your rank", "\\brank"], "(?:\\s*(?:/|out of)\\s*(\\d+))?");
    if (r) { out.rank = r[1]; if (r[2]) out.rankOf = r[2]; }
    const pc = grab(["percentile"]); if (pc) out.percentile = pc[1];
    const c = grab(["\\bcorrect answers?", "\\bcorrect questions?", "\\bcorrect", "\\bright answers?"]); if (c) out.correct = c[1];
    const w = grab(["\\bincorrect answers?", "\\bwrong answers?", "\\bincorrect", "\\bwrong"]); if (w) out.wrong = w[1];
    const a = grab(["questions attempted", "\\battempted"]); if (a) out.attempted = a[1];
    if (title) {
      const me = classifyMadeEasy(title);
      Object.assign(out, { name: title, type: me.type, subject: me.subject });
    }
    return out;
  }


  /* madeeasy.in/prep/mock-test-result : a Made Easy test analysis page */
  function meResult(doc, url) {
    const spans = Array.from(doc.querySelectorAll("span,h2,h3,div"));
    const labelEl = (txt) => spans.find(e => e.children.length === 0 && T(e) === txt) ||
                             spans.find(e => e.firstChild && String(e.firstChild.textContent || "").trim() === txt);
    const after = (txt) => { const e = labelEl(txt); return e && e.nextElementSibling ? T(e.nextElementSibling) : ""; };
    const totalTxt = after("Total Score");
    const tm = totalTxt.match(/(-?[\d.]+)\s*\/\s*([\d.]+)/);
    if (!tm) return null;
    const crumb = doc.querySelector("[aria-current='page']");
    const name = T(crumb) || (T(doc.querySelector("h1")) || "Made Easy test");
    const rk = after("Rank").match(/(\d+)\s*out\s*of\s*(\d+)/i);
    const num = (v) => { const m = String(v || "").match(/-?[\d.]+/); return m ? +m[0] : null; };
    const legend = (txt) => {
      const e = spans.find(x => x.children.length === 0 && T(x) === txt && x.nextElementSibling && /^-?[\d.]+$/.test(T(x.nextElementSibling)));
      return e ? num(T(e.nextElementSibling)) : null;
    };
    /* Subject and topic cards: an h3 name and label/value rows */
    const cards = (heading) => {
      const h = Array.from(doc.querySelectorAll("h2")).find(x => T(x) === heading);
      if (!h || !h.nextElementSibling) return [];
      return Array.from(h.nextElementSibling.children).map(c => {
        const o = { name: T(c.querySelector("h3")) };
        c.querySelectorAll(".flex.justify-between").forEach(r => {
          const sp = r.querySelectorAll("span"); if (sp.length >= 2) o[T(sp[0])] = T(sp[1]);
        });
        return o;
      }).filter(o => o.name);
    };
    const subj = cards("Subject Wise Analysis"), topics = cards("Topic-wise Performance");
    const overall = subj.find(o => (o.Score || "").endsWith("/" + tm[2])) || subj[0] || {};
    const split = {};
    for (const t of (topics.length ? topics : subj)) {
      const sc = (t.Score || "").match(/(-?[\d.]+)\s*\/\s*([\d.]+)/);
      const sname = subjectOf(t.name);
      if (sc && sname && t !== overall) split[sname] = { got: +sc[1], of: +sc[2] };
    }
    const k = classifyMadeEasy(name);
    const link = String(url || "").match(/linkId=([\w-]+)/);
    return {
      source: "Made Easy", name, type: k.type, subject: k.subject, n: k.n,
      externalId: link ? "me:" + link[1] : null,
      score: +tm[1], total: +tm[2],
      correct: legend("Correct"), wrong: legend("Incorrect"), skipped: legend("Unattempted"),
      rank: rk ? rk[1] : "", rankOf: rk ? rk[2] : "",
      percentile: num(after("Percentile")), time: after("Time Taken").replace(/^i/, "").trim(),
      avg: overall["Avg Score"] ? String(overall["Avg Score"]).split("/")[0] : "",
      highest: overall.Highest ? String(overall.Highest).split("/")[0] : "",
      split: Object.keys(split).length ? split : null, url: url || ""
    };
  }

  return { goResults, goExam, meResult, generic, classifyGo, classifyMadeEasy, subjectOf };
})();
