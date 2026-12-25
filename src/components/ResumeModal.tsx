import { useState } from 'react';
import { FileText, Mail } from 'lucide-react';
import { Modal } from './Modal';

const SECTIONS: { title: string; lines: string[] }[] = [
  {
    title: 'Objective',
    lines: [
      'B.Tech Computer Science student focused on Pega Development and Enterprise Application Development. Skilled in Pega Infinity Studio, Case Management, Data Pages, Data Transforms, Activities, Decision Rules, SLA and workflow automation. I also know Java, Python, AI/ML and Generative AI.',
    ],
  },
  {
    title: 'Education',
    lines: [
      'Vemu Institute of Technology, Chittoor · 2023 – 2027 · B.Tech Computer Science and Engineering · CGPA 9.30',
      'M.G.M Jr College, Srikalahasthi · 2021 – 2023 · Intermediate (MPC) · 90%',
      'Z.P High School, Srikalahasthi · 2020 – 2021 · Secondary School · 91%',
    ],
  },
  {
    title: 'Internships',
    lines: [
      'ServiceNow University · Feb 2026 – Apr 2026 · Virtual internship. Learned platform administration, workflows, reporting, Agentic AI, Flow Designer and the Automated Test Framework.',
      'APSSDC (SKILLUP) · May 2026 – Jul 2026 · Machine Learning with Python. Data preprocessing, model building, classification, regression and clustering with NumPy, Pandas and Scikit-Learn.',
    ],
  },
  {
    title: 'Projects',
    lines: [
      'Pega Loan Application Management System · Pega Infinity Studio, Case Management, Data Pages, Data Transforms, Decision Tables, Validation Rules, SLA and workflow automation. Automates loan applications from submission to approval or rejection.',
      'MedDigit AI · Python, Flask, Flask-SocketIO, SQLAlchemy, OpenRouter, OCR, HTML, CSS, JavaScript. Full-stack healthcare platform with real-time communication, medical-record digitization, patient management and emergency SOS workflows. AI pipeline with Neural OCR, Vision AI and LLMs.',
    ],
  },
  {
    title: 'Technical skills',
    lines: [
      'Pega: Pega Infinity Studio, case types, stages, process flows',
      'Frontend: React.js, JavaScript (ES6+), HTML5, CSS3, Tailwind CSS, REST API integration',
      'Backend: Python, FastAPI, Flask, Node.js, REST API design, WebSocket',
      'AI / ML: RAG pipelines, TensorFlow, PyTorch, Scikit-learn, OpenCV, Pandas, NumPy',
      'AI tools and automation: n8n, Claude, OpenAI APIs, Gemini, chatbots',
      'Databases: PostgreSQL, MySQL, Firebase, SQLite',
      'Cloud and DevOps: Google Cloud Platform, Docker, Git/GitHub, CI/CD',
      'Foundations: Data structures, machine learning',
    ],
  },
  {
    title: 'Certifications',
    lines: [
      'Pega Certified System Architect (CSA) — Pega Platform ’25',
      'Generative AI: Introduction and Applications — IBM / Coursera, Jul 2026',
      'Develop Generative AI Applications: Get Started — IBM / Coursera, Jul 2026',
      'Foundations: Data, Data, Everywhere — Google / Coursera, Aug 2026',
      'Introduction to Generative AI – Art of the Possible — AWS Training & Certification, Dec 2025',
    ],
  },
  {
    title: 'Achievements',
    lines: [
      'Winner — Government-Sponsored Hackathon 2026 (APSSDC & District Collector, Chittoor). Built MediGidit, an AI-powered medical digitization and emergency-response platform. 1st place among 120 teams.',
      '2nd Prize — 24-Hour National-Level Hackathon, Narayana Engineering College, Gudur (Feb 2026). Built an AI-powered face-recognition attendance system. 2nd place among 150 teams.',
      'Reliance Foundation Undergraduate Scholar — one of 5,000 chosen from 58,000 first-year applicants nationwide, Feb 2024.',
      'Google Cloud Arcade Facilitator Program — multiple hands-on labs, 107 points, Jul – Dec 2025.',
    ],
  },
];

export function ResumeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Resume — Kaligiri Hemadri"
      subtitle="B.Tech CSE · Pega Certified System Architect (CSA) · Hackathon winner"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="rounded-2xl bg-brand-soft/70 px-4 py-3.5 text-sm font-semibold leading-relaxed text-brand-dark">
          I built this project to show my skills. I am open to job and internship opportunities.
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          <a href="mailto:hemadrik2006@gmail.com" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-white px-3 text-ink hover:bg-page">
            <Mail size={14} className="text-brand" /> hemadrik2006@gmail.com
          </a>
        </div>
        {SECTIONS.map((section) => (
          <section key={section.title}>
            <h3 className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-brand">{section.title}</h3>
            <ul className="mt-1.5 space-y-1.5 text-[13px] leading-relaxed text-ink/80">
              {section.lines.map((line) => (
                <li key={line} className="flex gap-2">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand/50" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <button type="button" onClick={onClose} className="btn-primary w-full !min-h-[48px]">Close</button>
      </div>
    </Modal>
  );
}

export function ResumeButton({
  label = 'View my resume',
  secondary = false,
  className = '',
}: {
  label?: string;
  secondary?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={`${secondary ? 'btn-secondary' : 'btn-primary'} !min-h-11 px-4 text-sm ${className}`}
      >
        <FileText size={16} /> {label}
      </button>
      <ResumeModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
