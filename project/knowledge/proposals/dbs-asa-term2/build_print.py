import base64
logo=base64.b64encode(open('/Users/ampstark/Projects/codelab/codelab-school-supa/public/logo.svg','rb').read()).decode()
html=r'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>DBS ASA Proposal — Term 2</title>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
@page{size:A4;margin:22mm 16mm 18mm 16mm;
 @top-left{content:"CodeLab Thailand";font:600 8pt Inter,sans-serif;color:#c2370b}
 @top-right{content:"DBS ASA Programme Proposal · Term 2";font:500 8pt Inter,sans-serif;color:#6b645d}
 @bottom-left{content:"CodeLab Thailand · www.codelabthailand.com · 089-153-0539";font:8pt Inter,sans-serif;color:#8a837c}
 @bottom-right{content:"Page " counter(page) " of " counter(pages);font:8pt Inter,sans-serif;color:#8a837c}}
@page:first{@top-left{content:none}@top-right{content:none}}
*{box-sizing:border-box}
body{margin:0;font:9.5pt/1.5 Inter,Arial,sans-serif;color:#1f1b18;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1,h2,h3{font-family:Outfit,Inter,sans-serif;margin:0;line-height:1.15}
h2{font-size:13.5pt;color:#c2370b;margin:16pt 0 6pt;padding-bottom:3pt;border-bottom:1.2pt solid #f4511e;break-after:avoid}
h3{font-size:11pt;margin:10pt 0 4pt;break-after:avoid}
p{margin:0 0 6pt}
ul{margin:0 0 6pt;padding-left:14pt}li{margin-bottom:2pt}
.head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2.5pt solid #f4511e;padding-bottom:10pt;margin-bottom:12pt}
.head img{height:22pt}
.head .ref{text-align:right;font-size:8.5pt;color:#6b645d;line-height:1.5}
.head .ref b{color:#1f1b18}
.title h1{font-size:22pt;color:#1f1b18}
.title .sub{font-size:11pt;color:#c2370b;font-weight:600;margin:4pt 0 10pt}
table{width:100%;border-collapse:collapse;margin:4pt 0 8pt;break-inside:avoid}
th,td{border:0.6pt solid #d9d2cb;padding:4.5pt 6pt;text-align:left;vertical-align:top}
th{background:#fff1eb;color:#8f2a08;font-weight:600;font-size:8.8pt}
td.n,th.n{text-align:right;white-space:nowrap}td.c,th.c{text-align:center}
.info td{border:0;padding:2pt 6pt 2pt 0}.info td:first-child{width:28mm;color:#6b645d}
.day{font-weight:700;color:#fff;background:#10223a;padding:1pt 6pt;border-radius:3pt;white-space:nowrap}
.slot{font-weight:600;color:#c2370b;white-space:nowrap}
.tt td{height:15mm;vertical-align:middle}
.tt .go{background:#ffe3d8}.tt .iq{background:#fcd0bf}
.tt td b{display:block}
.kv td:first-child{width:32mm;color:#6b645d;background:#faf7f4}
.price td.n b{font-size:10.5pt}
.note{font-size:8.3pt;color:#6b645d}
.two{display:grid;grid-template-columns:1fr 1fr;gap:10pt}
.box{border:0.8pt solid #f4511e;border-radius:4pt;padding:8pt 10pt;break-inside:avoid}
.contact td:first-child{width:30mm;color:#6b645d}
.pb{break-before:page}.nw{white-space:nowrap}
</style></head><body>
<div class="head"><img src="data:image/svg+xml;base64,LOGO" alt="CodeLab Thailand">
<div class="ref"><b>Proposal for Denla British School (DBS)</b><br>Date: 14 December 2026<br>Quotation ref.: QT2026120001</div></div>

<div class="title"><h1>ASA Robotics &amp; STEM Programme — Term 2</h1>
<div class="sub">AY 2026/27 · Term 2: 5 January – 2 April 2027</div></div>

<table class="info"><tr><td>Submitted by</td><td>CodeLab Thailand (Kid Power Co., Ltd.)</td></tr>
<tr><td>Contact</td><td>Khun Amp · 089-153-0539 · heycodelab@gmail.com</td></tr>
<tr><td>Website</td><td>www.codelabthailand.com</td></tr>
<tr><td>Programme</td><td>After-School Activity (ASA) — 2 courses: VEX GO Robotics &amp; STEM, VEX IQ Robotics</td></tr>
<tr><td>Schedule</td><td><span class="day">Thursday</span> VEX GO (2 classes) &nbsp; <span class="day">Friday</span> VEX IQ</td></tr></table>

<h2>Programme overview</h2>
<p>Our Robotics ASA programme delivers STEM education through hands-on robotics. Students explore Science, Technology, Engineering and Mathematics while building, programming and testing their own robots. For Term 2, CodeLab Thailand offers two progressive VEX pathways: VEX GO for Y3 – Y5 and VEX IQ for Y6 – Y9. The programme is designed for students who want to:</p>
<ul><li>Experience STEM education through practical robotics projects</li><li>Develop critical thinking and problem-solving skills</li><li>Build teamwork and communication abilities</li><li>Gain hands-on experience in engineering and coding</li></ul>

<h2>Courses at a glance</h2>
<table><thead><tr><th>#</th><th>Course</th><th>Level</th><th>Day &amp; ASA slot</th><th class="c">Session</th><th class="c">Capacity</th><th class="n">Rate</th></tr></thead><tbody>
<tr><td>1</td><td><b>VEX GO Robotics &amp; STEM</b></td><td class="nw">Y3 – Y5</td><td><span class="day">Thursday</span><br><span class="slot">Slot 1 · 15:20 – 16:20</span><br><span class="slot">Slot 2 · 16:20 – 17:20</span></td><td class="c">1 hr</td><td class="c">4 – 10 / class</td><td class="n">550 THB / hr / student</td></tr>
<tr><td>2</td><td><b>VEX IQ Robotics</b></td><td class="nw">Y6 – Y9</td><td><span class="day">Friday</span><br><span class="slot">Slots 1 + 2 · 15:20 – 17:20</span></td><td class="c">2 hrs</td><td class="c">6 – 20</td><td class="n">450 THB / hr / student</td></tr>
</tbody></table>

<h2>Weekly timetable</h2>
<table class="tt"><thead><tr><th style="width:30%">ASA slot</th><th style="width:35%">Thursday</th><th style="width:35%">Friday</th></tr></thead><tbody>
<tr><td><b>Slot 1</b><span class="slot">15:20 – 16:20</span></td><td class="go"><b>VEX GO Robotics &amp; STEM — Class 1</b>Y3 – Y5 · 1 hr</td><td class="iq" rowspan="2"><b>VEX IQ Robotics</b>Y6 – Y9 · 2 hrs (slots 1 + 2)<br><span class="slot">15:20 – 17:20</span></td></tr>
<tr><td><b>Slot 2</b><span class="slot">16:20 – 17:20</span></td><td class="go"><b>VEX GO Robotics &amp; STEM — Class 2</b>Y3 – Y5 · 1 hr</td></tr>
</tbody></table>

<h2 class="pb">Course details</h2>
<h3>1. VEX GO Robotics &amp; STEM (Y3 – Y5 · Ages 8–11)</h3>
<p>VEX GO Robotics &amp; STEM lets students dive deeper into robotics and STEM concepts. Using VEX GO kits, students learn to design, build and program robots with block-based coding. The course focuses on engineering principles, computational thinking and collaborative problem-solving through challenges and projects — students build critical STEM skills while working in teams to create functional robots and compete in fun activities.</p>
<table class="kv"><tr><td>Level</td><td>Y3 – Y5 (Ages 8–11)</td></tr><tr><td>Equipment</td><td>VEX GO kits (not included)</td></tr><tr><td>Session length</td><td>1 hour per session</td></tr><tr><td>Capacity</td><td>4 – 10 students per class</td></tr><tr><td>Day / slot</td><td><span class="day">Thursday</span> 2 classes — <span class="slot">ASA slot 1 · 15:20 – 16:20</span> and <span class="slot">ASA slot 2 · 16:20 – 17:20</span></td></tr><tr><td>Rate</td><td>550 THB / hour / student (1 session = 1 hr = 550 THB)</td></tr></table>

<h3>2. VEX IQ Robotics (Y6 – Y9 · Ages 10–14)</h3>
<p>VEX IQ Robotics gives students an advanced experience in robotics and STEM. Using VEX IQ systems, students master robot design, complex building techniques, and programming with both block-based and text-based coding. The course emphasises the engineering design process, strategic thinking and teamwork — taking their STEM skills to the next level.</p>
<table class="kv"><tr><td>Level</td><td>Y6 – Y9 (Ages 10–14)</td></tr><tr><td>Equipment</td><td>VEX IQ kits (not included)</td></tr><tr><td>Session length</td><td>2 hours per session (extended)</td></tr><tr><td>Capacity</td><td>6 – 20 students</td></tr><tr><td>Day / slot</td><td><span class="day">Friday</span> <span class="slot">ASA slots 1 + 2 · 15:20 – 17:20</span></td></tr><tr><td>Rate</td><td>450 THB / hour / student (1 session = 2 hrs = 900 THB)</td></tr></table>

<div style="break-inside:avoid"><h2>Term 2 teaching schedule</h2>
<p>Term 2 — 5 Jan 2027 to 2 Apr 2027 (13 weeks less Half-Term, 15 – 19 Feb 2027), from the DBS AY2026/27 calendar: 12 Thursdays and 12 Fridays.</p>
<table><thead><tr><th>Course</th><th>Day</th><th>ASA slot</th><th class="c">Sessions / term</th><th class="c">Hrs / session</th><th class="c">Total hours</th></tr></thead><tbody>
<tr><td>VEX GO Robotics &amp; STEM — Class 1</td><td>Thursday</td><td>Slot 1 · 15:20 – 16:20</td><td class="c">12</td><td class="c">1</td><td class="c">12</td></tr>
<tr><td>VEX GO Robotics &amp; STEM — Class 2</td><td>Thursday</td><td>Slot 2 · 16:20 – 17:20</td><td class="c">12</td><td class="c">1</td><td class="c">12</td></tr>
<tr><td>VEX IQ Robotics</td><td>Friday</td><td>Slots 1 + 2 · 15:20 – 17:20</td><td class="c">12</td><td class="c">2</td><td class="c">24</td></tr>
</tbody></table></div>

<h2>Pricing summary</h2>
<table class="price"><thead><tr><th>Course</th><th>Level</th><th>Unit</th><th class="n">Rate (THB)</th><th>Per session</th></tr></thead><tbody>
<tr><td>1. VEX GO Robotics &amp; STEM</td><td class="nw">Y3 – Y5</td><td>per hour / student</td><td class="n"><b>550</b></td><td>1 session = 1 hr = 550 THB</td></tr>
<tr><td>2. VEX IQ Robotics</td><td class="nw">Y6 – Y9</td><td>per hour / student</td><td class="n"><b>450</b></td><td>1 session = 2 hrs = 900 THB</td></tr>
</tbody></table>
<p class="note">All rates are per student and exclusive of VAT. Equipment (robotics kits and spare parts) is not included unless otherwise agreed. Billed on the number of students enrolled and the hours taught. See quotation QT2026120001.</p>

<div class="two" style="margin-top:12pt">
<div class="box"><h3 style="margin-top:0">What's included</h3><ul style="margin:0"><li>Qualified robotics / STEM instructors (CodeLab-certified)</li><li>Structured curriculum aligned with the VEX Robotics Education standard</li><li>Progress tracking and an end-of-term student showcase</li><li>Classroom management and pastoral care during ASA sessions</li></ul></div>
<div class="box"><h3 style="margin-top:0">Next steps &amp; contact</h3><p>We would be delighted to finalise class lists, confirm exact term dates and schedule a site visit at DBS.</p>
<table class="info contact" style="margin:0"><tr><td>Contact person</td><td>Khun Amp (CodeLab Thailand)</td></tr><tr><td>Phone</td><td>089-153-0539</td></tr><tr><td>Email</td><td>heycodelab@gmail.com</td></tr><tr><td>Website</td><td>www.codelabthailand.com</td></tr></table></div>
</div>
<p style="margin-top:12pt">Thank you for considering CodeLab Thailand as your robotics &amp; STEM education partner. We look forward to inspiring the next generation of innovators at Denla British School.</p>
</body></html>'''
open('print.html','w').write(html.replace('LOGO',logo))
