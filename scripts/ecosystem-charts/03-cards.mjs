// One card per implementation. The three charts open with their labels and
// values when selected. Small copies of those charts sit on the selection
// boxes. The same
// counts as the tables open under Counts, in the
// same order on every card. A count that is not measured is left off the
// card, and it is not drawn as zero. A comparison chart with no measured spoke is left off the
// card. n/a stays out of the assurance score. Fuzz targets listed in
// ctx.model.pending say "pending fix".
import { figure, layered, assuranceRadial, radar, svgOnce, esc, median, govMark, releaseStage, releaseMark, assuranceRank, assuranceEmblem } from "../charts.mjs";
import { codeHealth } from "./06-stars.mjs";
import { crateModel, nodeModel } from "./35-crate-tree.mjs";

function radarJson(obj) {
    return JSON.stringify(obj).replace(/</g, "\\u003c");
}
const GLYPH = { "yes": "\u25CF", "partial": "\u25D0", "not found": "\u25CB", "n/a": "\u2013" };

// Stability checklist meter: one segment per criterion in data/stability.json
// (met solid with a tick, not met empty with a cross, not measured hatched
// with a question mark). With no criteria written yet, one hatched bar says
// so in words. Never drawn as zero.
const STAB_GLYPH = { met: "\u2713", not_met: "\u2715", not_measured: "?" };
function stabMeter(st) {
    const segs = st.total ? "<ul class=\"eco-stab-meter\">" + st.cells.map(function (c) {
        var status = c.status.replace("_", " ");
        return "<li class=\"eco-stab-seg s-" + c.status + "\"><span class=\"eco-stab-glyph\" aria-hidden=\"true\">" + STAB_GLYPH[c.status] + "</span><span class=\"eco-stab-name\">" + esc(c.label) + "</span><span class=\"eco-stab-state\">" + esc(status) + "</span></li>";
    }).join("") + "</ul>" : "<span class=\"eco-stab-seg s-not_measured s-all\">not measured</span>";
    const names = { met: "met", not_met: "not met", not_measured: "not measured" };
    const used = st.total ? ["met", "not_met", "not_measured"].filter(function (k) { return st.cells.some(function (c) { return c.status === k; }); }) : ["not_measured"];
    const relKey = "<ul class=\"eco-markkey\">" + used.map(function (k) {
        return "<li><span class=\"eco-stab-seg s-" + k + " eco-keyseg\">" + STAB_GLYPH[k] + "</span> " + names[k] + "</li>";
    }).join("") + "</ul>";
    const lists = (st.total ? ["met", "not_met", "not_measured"].map(function (k) {
        const xs = st.cells.filter(function (c) { return c.status === k; });
        return xs.length ? "<p class=\"eco-stab-list s-" + k + "\"><b>" + STAB_GLYPH[k] + " " + ({ met: "Met", not_met: "Not met", not_measured: "Not measured" })[k] + ":</b> " + esc(xs.map(function (c) { return c.label; }).join(", ")) + "</p>" : "";
    }).join("") : "") + st.tags.filter(function (t) { return t.status !== "n/a"; }).map(function (t) { return "<p class=\"eco-stab-tag\"><b>" + esc(t.label) + ":</b> " + (t.tag ? esc(t.tag) + "" : "not measured") + "</p>"; }).join("");
    return "<div class=\"eco-stab\"><p class=\"eco-stab-h\"><b>Release</b> <span" + (st.measured ? "" : " class=\"nm\"") + ">" + esc(st.text) + "</span></p>" +
        relKey +
        segs +
        (lists ? "<details class=\"ch-more\"><summary>Checks</summary>" + lists + "</details>" : "") + "</div>";
}

// Research's card takeaway, with every clause computed from the cells.
function names(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
function cardsTakeaway(rows) {
    const st = function (r, id) { return r.assurance.cells.filter(function (c) { return c.id === id; })[0].status; };
    const allYes = rows.filter(function (r) { return r.assurance.cells.every(function (c) { return c.status === "yes"; }); });
    const specYes = rows.filter(function (r) { return st(r, "formal_spec") === "yes"; }).map(function (r) { return r.name; });
    const fvP = rows.filter(function (r) { return st(r, "formal_verification") === "partial"; }).map(function (r) { return r.name; });
    const fvY = rows.filter(function (r) { return st(r, "formal_verification") === "yes"; }).map(function (r) { return r.name; });
    const core = rows.filter(function (r) { return r.lineage.cls === "core"; })[0];
    return (allYes.length ? names(allYes.map(function (r) { return r.name; })) + " has all six verification layers marked yes" : "No implementation has all six verification layers marked yes") +
        "; a written formal spec marked yes appears " + (specYes.length === 1 ? "only for " + specYes[0] : "for " + (specYes.length ? names(specYes) : "none")) +
        ", formal verification is " + (fvY.length ? "yes for " + names(fvY) + ", " : "") + (fvP.length ? "partial for " + names(fvP) + " and " : "") + "not found elsewhere" +
        (core && st(core, "differential") === "n/a" ? ", and " + core.name + "\u2019s differential cell is n/a because Core is the reference." : ".");
}

function treeOf(ctx, slug) {
    return (ctx.data.trees || []).filter(function (t) { return t.slug === slug; })[0] || null;
}
function counted(tree, id) {
    var cell = tree && tree.values && tree.values[id];
    if (!cell || cell.status === "not-measured" || cell.status === "not-found" || !cell.text) return "not measured";
    return cell.text;
}
function metricText(metrics, id) {
    var cell = metrics && metrics[id];
    if (!cell || !cell.text) return "not measured";
    return cell.text;
}
const HINT = {
    "Program": "Implementation lines minus tooling.",
    "Implementation": "tokei code lines, one bucket per file.",
    "Tests / line": "Test lines for each implementation line.",
    "Tooling": "Build and check code outside the program.",
    "Vendored": "Bundled libraries. Line count when this tree is in the code table.",
    "Locale": "Translation files.",
    "Large files": "Share of program lines in files of 1,000 or more.",
    "Rules share": "Share on the rules side of that tree's own cut.",
    "Modules": "Optional modules named by that project.",
    "Independent": "Modules maintained outside the project.",
    "License": "The repository license file.",
    "Languages": "Languages with 5% or more of the code.",
    "Direct deps": "Direct third-party libraries of a default node build.",
    "Authors": "Human commit authors from 2025-11-25 through 2026-11-25.",
    "Releases": "Tags in the last 12 months.",
    "CI jobs": "GitHub Actions jobs at the pin.",
    "Fuzz targets": "Declared fuzz harnesses at the pin."
};
function fact(label, text, extra, opt) {
    var title = [HINT[label] || "", extra || ""].filter(Boolean).join(" ");
    return "<div class=\"eco-fact" + (opt ? " eco-fact-opt" : "") + "\"><dt>" + esc(label) + "</dt><dd" + (title ? " title=\"" + esc(title) + "\"" : "") + ">" + esc(text) + "</dd></div>";
}
function liveFact(label, text, extra) {
    if (text === "not measured" || text === "no cut") return "";
    return fact(label, text, extra);
}
function liveGroup(name, parts) {
    var body = parts.filter(Boolean).join("");
    return body ? "<div class=\"eco-card-group\">" + esc(name) + "</div>" + body : "";
}
function fold(cls, summary, body) {
    if (!body) return "";
    return "<details class=\"ch-more " + cls + "\"><summary>" + summary + "</summary><dl class=\"eco-counts\">" + body + "</dl></details>";
}
function numCell(tree, id) {
    var cell = tree && tree.values && tree.values[id];
    if (!cell || cell.status !== "measured" || typeof cell.value !== "number") return null;
    return cell;
}
function testLines(metrics) {
    if (!metrics) return null;
    var keys = ["test_insource", "test_folder", "test_fuzz", "test_property"], sum = 0, i, cell;
    for (i = 0; i < keys.length; i++) {
        cell = metrics[keys[i]];
        if (!cell || cell.status !== "measured" || typeof cell.value !== "number") return null;
        sum += cell.value;
    }
    cell = metrics.test_split_total;
    if (cell && cell.status === "measured" && cell.value !== sum) throw new Error("card checkout tests do not match test_split_total");
    return sum;
}
function checkoutOf(r, tree) {
    if (!tree) return null;
    var program = numCell(tree, "program_code"), tooling = numCell(tree, "tooling_code");
    var vend = numCell(tree, "vendored_code"), loc = numCell(tree, "locale_code");
    var tests = testLines(r.metrics);
    if (!program || !tooling || !vend || !loc || tests === null) throw new Error("card checkout missing a measured part for " + r.slug);
    return {
        program: program.value, tests: tests, tooling: tooling.value, vend: vend.value, loc: loc.value,
        total: program.value + tests + tooling.value + vend.value + loc.value,
        text: { program: program.text, tests: tests.toLocaleString("en-US"), tooling: tooling.text, vend: vend.text, loc: loc.text }
    };
}
function rulesReading(tree) {
    if (!tree) return { text: "not measured", value: null };
    var cell = tree.values && tree.values.rules_share;
    if (!cell) return { text: "no cut", value: null };
    if (cell.status !== "measured" || typeof cell.value !== "number") return { text: cell.text || "not measured", value: null };
    return { text: cell.text, value: cell.value };
}
export default {
    slot: "chart-cards",
    build: function (ctx) {
        const rows = ctx.model.rows;
        const diagrams = ctx.readJson("data/diagrams.json");
        const policy = ctx.readJson("data/policy-defaults.json");
        const policyBySlug = {};
        (policy.rows || []).forEach(function (row) {
            if (policyBySlug[row.slug]) throw new Error("cards: duplicate policy " + row.slug);
            policyBySlug[row.slug] = row;
        });
        const optionSlug = {};
        (policy.option_slugs || []).forEach(function (slug) { optionSlug[slug] = true; });
        function policyFacts(slug) {
            var row = policyBySlug[slug];
            if (!row) throw new Error("cards: no policy row for " + slug);
            var cols = (policy.shared || []).concat(optionSlug[slug] ? (policy.options || []) : []);
            return cols.map(function (col) {
                var text = row.cells && row.cells[col.id];
                if (!text) throw new Error("cards: policy cell missing " + slug + "/" + col.id);
                var opt = (policy.options || []).some(function (c) { return c.id === col.id; });
                return fact(col.name, text, col.what, opt);
            });
        }
        const diagramBySlug = {};
        (diagrams.rows || []).forEach(function (row) {
            if (diagramBySlug[row.slug]) throw new Error("cards: duplicate diagram " + row.slug);
            if (!row.bands || !row.bands.length || !row.edges || !row.links) throw new Error("cards: empty diagram " + row.slug);
            diagramBySlug[row.slug] = row;
        });
        const med = median(rows.map(function (r) { return r.assurance.pct; }));
        const pendFuzz = "fuzz_targets" in ctx.model.pending;
        const health = codeHealth(rows, ctx.model.pending);
        const checkouts = rows.map(function (r) { return checkoutOf(r, treeOf(ctx, r.slug)); });
        function cellText(tree, id) { var n = numCell(tree, id); return n ? n.text : "not measured"; }
        const cmpAxes = [
            { short: "Checkout", get: function (c) { return c ? c.total : null; }, text: function (c) { return c ? c.total.toLocaleString("en-US") : "not measured"; } },
            { short: "Program", get: function (c, tree) { var n = numCell(tree, "program_code"); return n ? n.value : null; }, text: function (c, tree) { return cellText(tree, "program_code"); } },
            { short: "Large files", get: function (c, tree) { var n = numCell(tree, "share_lines_ge_1000"); return n ? n.value : null; }, text: function (c, tree) { return cellText(tree, "share_lines_ge_1000"); } },
            { short: "Tests / line", get: function (c, tree) { var n = numCell(tree, "test_per_implementation"); return n ? n.value : null; }, text: function (c, tree) { return cellText(tree, "test_per_implementation"); } },
            { short: "Rules share", get: function (c, tree) { return rulesReading(tree).value; }, text: function (c, tree) { return rulesReading(tree).text; } }
        ].map(function (a) {
            var vals = rows.map(function (r, i) { return a.get(checkouts[i], treeOf(ctx, r.slug)); }).filter(function (v) { return typeof v === "number"; });
            var max = Math.max.apply(null, vals);
            if (!(max > 0)) throw new Error("card star: " + a.short + " has no measured maximum");
            return { short: a.short, label: a.short, max: max, get: a.get, text: a.text };
        });
        const cards = rows.map(function (r, idx) {
            const id = "card-" + r.slug;
            const a = r.assurance;
            const desc = r.name + ". Assurance " + a.score + " of " + a.max + ": " + a.cells.map(function (c) { return c.name + " " + c.status; }).join(", ") + ".";
            const NARROW_LABEL = { formal_spec: "Spec", test_vectors: "Vectors", property_tests: "Property", fuzzing: "Fuzz", formal_verification: "Proofs", differential: "Diff" };
            const cells = a.cells.map(function (c) { return Object.assign({}, c, { label: NARROW_LABEL[c.id] || c.short }); });
            const radialCls = r.internal ? "hl" : r.lineage.cls === "core" ? "core" : "";
            const radialThumb = svgOnce(id + "-r-sm", 168, assuranceRadial(cells, { size: 160, labels: "none", center: a.score + "/" + a.max, centerSub: "assurance", cls: radialCls }), r.name + " assurance thumbnail", desc);
            const radial = svgOnce(id + "-r", 360, assuranceRadial(cells, { size: 300, labelSize: 14, center: a.score + "/" + a.max, centerSub: "assurance", cls: radialCls }), r.name + " assurance radial", desc);
            const tree = treeOf(ctx, r.slug);
            const half = counted(tree, "files_holding_half");
            const names = r.metrics && Array.isArray(r.metrics.plugin_names) ? r.metrics.plugin_names : [];
            const own = metricText(r.metrics, "plugin_own");
            const fuzzText = pendFuzz ? "pending fix" : metricText(r.metrics, "fuzz_targets");
            const vendored = tree ? counted(tree, "vendored_code") : (r.stack && r.stack.vendored ? r.stack.vendored : "not measured");
            const starSeries = health.series(r, r.internal ? "hl" : r.lineage.cls === "core" ? "core" : "");
            const starDesc = r.name + " code health. " + health.axes.map(function (axis, i) { return axis.short + " " + starSeries.values[i].text; }).join(", ") + ". Median of " + rows.length + ": " + health.axes.map(function (axis, i) { return axis.short + " " + health.median.values[i].text; }).join(", ") + ".";
            const starThumb = svgOnce(id + "-s-sm", 168, radar(health.axes, [starSeries, health.median], { labels: "none", size: 168 }), r.name + " code-health thumbnail", starDesc, "eco-star");
            const star = svgOnce(id + "-s", 360, radar(health.axes, [starSeries, health.median], { labels: "short", values: true, pad: 64, size: 360 }), r.name + " code-health star", starDesc, "eco-star");
            const healthData = radarJson({
                axes: health.axes.map(function (a) { return { short: a.short, max: a.max, invert: !!a.invert, cadence: a.cadence || null, pending: !!a.pending }; }),
                series: [starSeries, health.median].map(function (s) { return { name: s.name, cls: s.cls || "", values: s.values.map(function (v) { return { v: v.v, text: v.text, pending: !!v.pending }; }) }; })
            });
            const cmpValues = cmpAxes.map(function (a) {
                var v = a.get(checkouts[idx], tree);
                return { v: v, text: a.text(checkouts[idx], tree) };
            });
            const cmpDesc = r.name + " comparisons. " + cmpAxes.map(function (a, i) { return a.short + " " + cmpValues[i].text; }).join(", ") + ".";
            const cmpMeasured = cmpValues.some(function (v) { return typeof v.v === "number"; });
            const cmpCls = r.internal ? "hl" : r.lineage.cls === "core" ? "core" : "";
            const cmpThumb = cmpMeasured ? svgOnce(id + "-cmp-sm", 168, radar(cmpAxes, [{ name: r.name, cls: cmpCls, values: cmpValues }], { labels: "none", size: 168 }), r.name + " comparison thumbnail", cmpDesc, "eco-star") : "";
            const cmpStar = cmpMeasured ? svgOnce(id + "-cmp", 380, radar(cmpAxes, [{ name: r.name, cls: cmpCls, values: cmpValues }], { labels: "short", values: true, pad: 78, size: 380 }), r.name + " comparison star", cmpDesc, "eco-star") : "";
            const cmpData = cmpMeasured ? radarJson({
                axes: cmpAxes.map(function (a) { return { short: a.short, max: a.max, invert: false, pending: false }; }),
                series: [{ name: r.name, cls: cmpCls, values: cmpValues.map(function (v) { return { v: v.v, text: v.text, pending: false }; }) }]
            }) : "";
            function zoomChart(caption, thumb, full, data, extra) {
                return "<details class=\"eco-zoom\"><summary><span class=\"eco-zoom-shut\">" + thumb + "<span class=\"eco-thumb-cap\">" + caption + "</span></span><span class=\"eco-zoom-open\">Close chart</span></summary><div class=\"eco-zoom-body\"><button type=\"button\" class=\"eco-zoom-x\">Close chart</button>" + full + (extra || "") + (data ? "<script type=\"application/json\" class=\"eco-radar\">" + data + "</script>" : "") + "</div></details>";
            }
            function wedge(status) {
                var uid = id + "-leg-" + status.replace(/[^a-z]/g, "");
                var hatch = status === "n/a" ? "<defs><pattern id=\"" + uid + "\" width=\"4\" height=\"4\" patternUnits=\"userSpaceOnUse\" patternTransform=\"rotate(45)\"><rect width=\"4\" height=\"4\" class=\"ch-hatch-bg\"/><line x1=\"0\" y1=\"0\" x2=\"0\" y2=\"4\" class=\"ch-hatch\"/></pattern></defs>" : "";
                var track = "<path d=\"M9 10 L9 3 A7 7 0 0 1 15.1 13.5 Z\" class=\"ch-wtrack\"" + (status === "n/a" ? " style=\"fill:url(#" + uid + ")\"" : "") + "/>";
                var fill = status === "yes" ? "<path d=\"M9 10 L9 3 A7 7 0 0 1 15.1 13.5 Z\" class=\"ch-wfill" + (radialCls ? " ch-w-" + radialCls : "") + "\"/>"
                    : status === "partial" ? "<path d=\"M9 10 L9 6 A4 4 0 0 1 12.5 12 Z\" class=\"ch-wfill ch-wfill-p" + (radialCls ? " ch-w-" + radialCls : "") + "\"/>" : "";
                return "<svg class=\"eco-wswatch\" viewBox=\"0 0 18 18\" width=\"18\" height=\"18\" aria-hidden=\"true\">" + hatch + track + fill + "</svg>";
            }
            const seen = {};
            cells.forEach(function (c) { seen[c.status] = 1; });
            const wedgeLabel = { "yes": "yes, 2 points", "partial": "partial, 1 point", "not found": "not found, 0 points", "n/a": "n/a, left out" };
            const markkey = "<ul class=\"eco-markkey\">" + ["yes", "partial", "not found", "n/a"].filter(function (s) { return seen[s]; }).map(function (s) {
                return "<li>" + wedge(s) + " " + wedgeLabel[s] + "</li>";
            }).join("") + "</ul>";
            const implShape = r.internal || r.lineage.cls !== "core" ? "circle" : "square";
            const implTone = r.internal ? "hl" : r.lineage.cls === "core" ? "core" : "all";
            const healthKey = "<p class=\"eco-series\"><span><i class=\"eco-swatch " + implShape + " " + implTone + "\" aria-hidden=\"true\"></i>" + esc(r.name) + "</span><span><i class=\"eco-swatch tri\" aria-hidden=\"true\"></i>Median</span></p>";
            const charts = "<div class=\"eco-card-charts\">" +
                zoomChart("Assurance", radialThumb, radial, "", markkey) +
                zoomChart("Health", starThumb, star, healthData, healthKey) +
                (cmpMeasured ? zoomChart("Compare", cmpThumb, cmpStar, cmpData) : "") +
                "</div>";
            const pk = r.picker;
            const rel = releaseStage(r.stability);
            const rank = assuranceRank(a);
            const emblem = "<p class=\"eco-emblem\" title=\"" + esc(rank.why) + "\">" + assuranceEmblem(rank.id) + "<span class=\"eco-emblem-l\"><b>" + esc(rank.label) + "</b><small>" + esc(rank.why) + "</small></span></p>";
            const pickBits = "<span class=\"eco-pick-bits\" hidden><span class=\"eco-gov eco-gov-" + pk.kind + "\" title=\"" + esc(pk.label) + "\"><span class=\"visually-hidden\">" + esc(pk.label) + ". </span>" + govMark(pk.kind) + (pk.keepers ? "<span class=\"eco-keepers\">" + pk.keepers + "</span>" : "") + "</span><span class=\"eco-rel eco-rel-" + rel.id + "\" title=\"" + esc(rel.why) + "\"><span class=\"visually-hidden\">" + esc(rel.label) + ". </span>" + releaseMark(rel.id) + "</span>" + (pk.age ? "<span class=\"eco-pick-age\" title=\"" + esc(pk.from) + "\">" + esc(pk.age) + "</span>" : "") + "</span>";
            function idChip(kind, value, extra) {
                if (!value || value === "not measured" || value === "no cut") return "";
                extra = extra || {};
                return "<li class=\"eco-id\"><span class=\"eco-id-k\">" + esc(kind) + "</span><span class=\"eco-id-v" + (extra.cls ? " " + extra.cls : "") + "\"" + (extra.title ? " title=\"" + esc(extra.title) + "\"" : "") + ">" + (extra.html || esc(value)) + "</span></li>";
            }
            var langNames = (r.stack && r.stack.languages ? r.stack.languages.split(",") : []).map(function (s) { return s.trim(); }).filter(Boolean);
            var idItems = [
                idChip(langNames.length > 1 ? "Languages" : "Language", langNames.join(", ")),
                idChip("License", r.stack && r.stack.license),
                idChip("Age", pk.age),
                idChip("Release", rel.label, { cls: "eco-rel-" + rel.id, title: rel.why, html: releaseMark(rel.id) + esc(rel.label) })
            ].filter(Boolean).join("");
            const badgeRow = idItems ? "<ul class=\"eco-ids\" aria-label=\"What this tree is\">" + idItems + "</ul>" : "";
            ctx.selectionMinis = ctx.selectionMinis || {};
            ctx.selectionMinis[r.slug] = [
                assuranceRadial(cells, { size: 64, labels: "none", cls: radialCls }),
                radar(health.axes, [starSeries, health.median], { labels: "none", size: 64 })
            ].concat(cmpMeasured ? [radar(cmpAxes, [{ name: r.name, cls: cmpCls, values: cmpValues }], { labels: "none", size: 64 })] : []);
            const axesData = radarJson({
                independence: r.lineage.label,
                assurance: { text: a.score + " of " + a.max, v: a.pct },
                accountability: { text: r.accountability.label, v: r.accountability.rank }
            });
            const profile = "<dl class=\"eco-profile\">" +
                "<div><dt>Independence</dt><dd>" + esc(r.lineage.label) + "</dd></div>" +
                "<div><dt>Assurance</dt><dd>" + esc(a.score + " of " + a.max) + "</dd>" + emblem + "</div>" +
                "<div><dt>Accountability</dt><dd>" + esc(r.accountability.label) + "</dd></div>" +
                "</dl><script type=\"application/json\" class=\"eco-axes\">" + axesData + "</script>";
            const read = r.reading || { label: "Not classified", detail: "", basis: "", writtenPair: "", writtenWait: "", quorumPair: "", quorum: "" };
            function quorumDots(raw) {
                var m = String(raw || "").match(/(\d+)\s+of\s+(\d+)/);
                if (!m) return "";
                var need = parseInt(m[1], 10), total = parseInt(m[2], 10);
                if (!(need >= 1 && total >= need && total <= 12)) return "";
                var dots = "";
                for (var i = 0; i < total; i++) dots += "<i" + (i < need ? " class=\"is-need\"" : "") + "></i>";
                return "<span class=\"tpl-q\" aria-hidden=\"true\">" + dots + "</span><span class=\"tpl-qtext\">" + need + " of " + total + "</span>";
            }
            function govLine(label, pair, wait) {
                var dots = quorumDots(pair);
                if (!dots && !wait) return "";
                return "<div class=\"eco-govline\"><span class=\"feature-k\">" + label + "</span>" + dots + (wait ? "<span class=\"tpl-wait\">" + esc(wait) + "</span>" : "") + "</div>";
            }
            const govLead = r.internal
                ? "On this reading only BLVM uses the written Commons rules."
                : read.label.indexOf("Not classified") === 0
                    ? "Not classified means this reading did not assign a label."
                    : "This implementation keeps its own governance.";
            function layerStack() {
                var layers = (ctx.data.governance && ctx.data.governance.layers) || [];
                if (layers.length !== 5) throw new Error("cards: expected 5 repository layers");
                var bands = layers.map(function (layer) {
                    if (!layer.purpose || !layer.repositories || !layer.repositories.length) throw new Error("cards: layer missing purpose or repositories");
                    var review = layer.review_period_days + "-day review";
                    if (layer.consensus_review_period_days) review += ", " + layer.consensus_review_period_days + "-day consensus review";
                    var pair = layer.signatures_required + " of " + layer.signatures_total;
                    return "<li class=\"eco-lband\"><div class=\"eco-lband-h\"><b>" + esc(layer.purpose) + "</b>" + quorumDots(pair) + "<span class=\"tpl-wait\">" + esc(review) + "</span></div><p class=\"eco-lrepos\">" + esc(layer.repositories.join(", ")) + "</p></li>";
                }).join("");
                return "<div class=\"eco-lstack\"><p class=\"eco-lcap\">Written repository layers.</p><ol>" + bands + "</ol></div>";
            }
            function nodeDiagram() {
                var m = nodeModel(ctx);
                return figure({
                    id: "fig-node",
                    cls: "eco-nodefig",
                    headline: m.headline,
                    caption: m.caption,
                    notes: m.notes,
                    title: m.title,
                    desc: m.desc,
                    chart: layered(m.bands, m.nodes, m.edges, { labelWidth: 0, maxNodeW: 180, narrowPerRow: 2 }),
                    sources: m.sources,
                    table: m.table
                });
            }
            function stackDiagram() {
                if (r.internal) {
                    var m = crateModel(ctx);
                    return figure({
                        id: "fig-lay-blvm",
                        cls: "eco-layfig",
                        headline: m.headline,
                        caption: m.caption,
                        notes: m.notes,
                        title: m.title,
                        desc: m.desc,
                        chart: layered(m.bands, m.nodes, m.edges, { labelWidth: 170, maxNodeW: 150, narrowPerRow: 2 }),
                        sources: m.sources,
                        table: m.table
                    });
                }
                var d = diagramBySlug[r.slug];
                if (!d) throw new Error("cards: no diagram for " + r.slug);
                var nodes = {};
                Object.keys(d.nodes).forEach(function (id) {
                    var n = d.nodes[id];
                    if (!n || !n.label) throw new Error("cards: diagram node missing a label " + id);
                    nodes[id] = { label: n.label, short: n.short || n.label, sub: n.sub || "", cls: n.cls || "", changed: false };
                });
                var edges = d.edges.map(function (e) {
                    if (!nodes[e.from] || !nodes[e.to]) throw new Error("cards: diagram edge missing a node");
                    return { from: e.from, to: e.to, dashed: !!e.dashed };
                });
                var bands = d.bands.map(function (b) {
                    return { label: b.label || "", sub: b.sub || "", rows: b.rows };
                });
                (d.changed || []).forEach(function (id) {
                    if (!nodes[id]) throw new Error("cards: changed library is not drawn " + id);
                    nodes[id].changed = true;
                });
                var desc = bands.map(function (b) {
                    return [].concat.apply([], b.rows).map(function (id) { return nodes[id].label; }).join(", ");
                }).join(". ") + ". " + edges.map(function (e) { return nodes[e.from].label + " to " + nodes[e.to].label; }).join("; ") + ".";
                var changedLabels = (d.changed || []).map(function (id) { return nodes[id].label; });
                if (changedLabels.length) desc += " Shaded dotted outline: " + changedLabels.join(", ") + ".";
                return figure({
                    id: "fig-lay-" + r.slug,
                    cls: "eco-layfig",
                    headline: d.headline,
                    caption: d.caption,
                    title: r.name + " layer diagram",
                    desc: desc,
                    chart: layered(bands, nodes, edges, { labelWidth: 0, maxNodeW: 156, perRow: 4, narrowPerRow: 2, align: "start" }),
                    sources: [{ label: d.source_label, href: d.source }],
                    table: {
                        caption: r.name + " dependencies",
                        columns: ["From", "Depends on"],
                        rows: d.links.map(function (pair) {
                            if (!nodes[pair[0]] || !nodes[pair[1]]) throw new Error("cards: diagram link missing a node");
                            return [pair[0], pair[1]];
                        })
                    }
                });
            }
            const govRead = "<section class=\"eco-govread" + (pk.kind === "commons" ? " is-commons" : "") + "\">" +
                "<div class=\"eco-govread-top\"><span class=\"eco-gov eco-gov-" + pk.kind + "\" title=\"" + esc(read.label) + "\">" + govMark(pk.kind) + (pk.keepers ? "<span class=\"eco-keepers\">" + pk.keepers + "</span>" : "") + "</span><b>" + esc(read.label) + "</b></div>" +
                "<p>" + esc(read.detail || govLead) + "</p>" +
                govLine("Written rule", read.writtenPair, read.writtenWait) +
                govLine("Quorum", read.quorumPair, "") +
                (r.internal ? layerStack() : "") +
                "<details><summary>Basis</summary><p>" + esc(read.basis) + (read.quorum ? " " + esc(read.quorum) : "") + "</p><p>" + govLead + " The article's form scores are judgments of a form. This reading does not copy them onto the project.</p></details>" +
                "<p class=\"eco-govread-note\">" + (r.internal ? "<a href=\"governance-designer.html\">Fork these rules</a>" : "<a href=\"#forms\">Forms</a>") + "</p></section>";
            const stage = "<div class=\"eco-stage\">" + charts + "<div class=\"eco-stage-view\"><div class=\"eco-laywrap\">" + stackDiagram() + "</div>" + (r.internal ? nodeDiagram() : "") + "</div></div>";
            return "<article class=\"eco-card" + (r.internal ? " internal" : "") + "\" id=\"" + id + "\" aria-labelledby=\"" + id + "-h\">" +
                pickBits +
                "<h3 id=\"" + id + "-h\">" + esc(r.name) + "</h3>" +
                "<div class=\"eco-sheet\">" +
                "<div class=\"eco-sheet-main\">" +
                "<div class=\"eco-card-head\">" +
                "<p class=\"eco-card-lede\">" + esc(r.lede) + "</p>" +
                "<div class=\"eco-meta\">" + badgeRow + "</div>" +
                profile +
                "</div>" +
                govRead +
                "<div class=\"eco-band\"><h4 class=\"eco-card-label\">Layer diagram</h4>" + stage + "</div>" +
                "</div>" +
                fold("eco-onchart-fold", "On the charts",
                    liveGroup("Code", [
                        liveFact("Program", counted(tree, "program_code")),
                        liveFact("Tests / line", counted(tree, "test_per_implementation")),
                        liveFact("Large files", counted(tree, "share_lines_ge_1000"), half === "not measured" ? "" : half + " files hold half"),
                        liveFact("Rules share", counted(tree, "rules_share"), tree && tree.instrument ? tree.instrument : "")
                    ]) +
                    liveGroup("Stack", [liveFact("Direct deps", r.deps.text)]) +
                    liveGroup("Last 12 months", [
                        liveFact("Authors", metricText(r.metrics, "authors_12m")),
                        liveFact("Tagged releases", metricText(r.metrics, "releases_12m")),
                        liveFact("Shipped releases", metricText(r.metrics, "shipped_12m")),
                        liveFact("Release series", metricText(r.metrics, "release_lines_12m")),
                        liveFact("Release checks", r.stability.text),
                        liveFact("Fuzz targets", fuzzText)
                    ])) +
                stabMeter(r.stability) +
                fold("eco-rest", "Other counts",
                    liveGroup("Code", [
                        liveFact("Implementation", counted(tree, "implementation_code")),
                        liveFact("Tooling", counted(tree, "tooling_code")),
                        liveFact("Vendored", vendored),
                        liveFact("Locale", counted(tree, "locale_code"))
                    ]) +
                    liveGroup("Modules", [
                        liveFact("Modules", own, names.length ? names.join(", ") : ""),
                        liveFact("Independent", metricText(r.metrics, "plugin_independent"))
                    ]) +
                    liveGroup("Last 12 months", [liveFact("CI jobs", metricText(r.metrics, "ci_jobs"))]) +
                    liveGroup("Relay defaults", policyFacts(r.slug))) +
                "</div>" +
                "</article>";
        }).join("");
        return figure({
            id: "fig-cards",
            cls: "ch-wide-fig",
            headline: "The median implementation scores " + med + "% on assurance. One card per implementation.",
            caption: "The card leads with a short description of what that tree is, then language, license, age, and release, then the three scores. The assurance score carries this page's rank for that tree. Then this page's governance reading, then the layer diagram with the three charts. Relay defaults from the 2026-11-28 reading sit under Other counts. The seven options read on the Core-layout trees stay on that table, and a card lists them only for those trees. The compare view lines two trees up. It shows one of those options only when both trees were read for it. A grey row is the same default. The description is taken from that tree's README at its pin, or from the history already on this page. The reading uses the same mark as the graph. A signature count is one dot per key: orange must sign, gray is another key in the set. BLVM's reading includes the written rule, the governance-node quorum, and the five written repository layers. Every profile then draws the libraries or crates its default node links, in the same panel. On a fork, a light blue shaded dotted outline marks a library whose sources differ from the parent that fork names. A box marked vendored is a path the line counter already treats that way. These drawings are not signature layers. Not classified means this reading did not assign a label. The article's form scores are not copied onto the project. The blvm-node box opens a diagram of that crate. Clicking the open diagram returns to the layer diagram. On a wide card the three charts sit above the layer diagram. On a narrower card they sit beside it. Selecting one replaces the diagram. Selecting it again, or clicking the open chart, returns the diagram. Language, license, and age, when this page states them, are badges on the card. A hatched spoke is not measured, and it is not drawn as zero. A count that is not measured is left off the card. When none of the five comparisons is measured, that chart is left off the card.",
            html: "<div class=\"eco-cards\">" + cards + "</div>",
            measures: "Assurance counts which of six kinds of evidence each project shows that it follows Bitcoin's rules; it matters because a node that disagrees with the others splits from them.",
            takeaway: cardsTakeaway(rows),
            notes: ["A line says not measured when that tree is not in the file that holds the count. Vendored lines come from the code table when the tree is measured there, and from the stack note otherwise. Module names, when the card has them, are on the Modules row. Release stability asks whether a project has a release line an operator can run and expect to stay fixed. " + esc(ctx.model.stability.rule) + " " + esc(ctx.model.stability.note) + ctx.model.stability.extra.map(function (x) { return " " + esc(x.name) + ": " + esc(x.note); }).join(""), (pendFuzz ? "Fuzz target counts are being corrected in a separate change and are shown as &ldquo;pending fix&rdquo;." : "Fuzz targets are declared harnesses at the pinned commit.")],
            sources: [{ label: "data/verification.json" }, { label: "data/implementations.json" }, { label: "data/stack.json" }, { label: "data/metrics.json" }, { label: "data/stability.json" }, { label: "data/policy-defaults.json" }],
            table: {
                caption: "Implementation cards",
                columns: ["Implementation", "Lineage", "Accountability", "Module system", "Assurance", "Program", "Tests / line", "Modules", "License", "Authors, trailing year", "Release stability"],
                rows: rows.map(function (r) {
                    var tree = treeOf(ctx, r.slug);
                    return [r.name, r.lineage.label, r.accountability.full, metricText(r.metrics, "plugin_system"), r.assurance.score + " of " + r.assurance.max, counted(tree, "program_code"), counted(tree, "test_per_implementation"), metricText(r.metrics, "plugin_own"), r.stack && r.stack.license ? r.stack.license : "not measured", metricText(r.metrics, "authors_12m"), r.stability.text];
                })
            }
        });
    }
};
