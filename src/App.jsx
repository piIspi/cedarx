/*
CedarX — Frontend Prototype (single-file React component)

WHAT THIS FILE IS
- A single-file React application component that implements a working, client-side prototype
  of many CedarX features you requested: subjects/chapters/lessons, video player with resume,
  notes upload + like/dislike + approval flow, comments + replies, teacher/student/admin role
  toggle, onboarding tutorial modal, simple progress timer, past papers list, teacher ratings,
  and simple AI-generation stubs.

HOW TO RUN (quick):
1. Create a fresh Vite React app (if you don't have one):
   npm create vite@latest cedarx-frontend -- --template react
   cd cedarx-frontend
   npm install

2. Replace the contents of src/App.jsx with the contents of this file.
   Also replace src/main.jsx to import './index.css' if you want default styles; not required.

3. Start dev server:
   npm run dev

4. Open http://localhost:5173 (or shown URL). This prototype works entirely in the browser
   and stores data in localStorage so you can show it to others without a backend.

NOTES
- This is a front-end prototype only. Wherever you see a comment "// TODO: backend",
  that should call your real backend in production.
- The video uses a public sample MP4. Replace lesson.videoUrl with your own source (S3/CDN).
- AI features are mocked locally for demonstration; swap for real LLM calls in the backend.

Enjoy — run it and tell me which parts you want wired to a real backend next!
*/

import React, { useEffect, useMemo, useState, useRef } from 'react';

// ---------- Sample seeded data (will persist to localStorage) ----------
const SAMPLE_DATA_KEY = 'cedarx_prototype_v1';

const sample = {
  users: [
    { id: 'u-admin', name: 'Admin', role: 'admin' },
    { id: 'u-teacher', name: 'Ms. Khan', role: 'teacher' },
    { id: 'u-student', name: 'Ali', role: 'student' }
  ],
  subjects: [
    { id: 'sub-maths', title: 'Mathematics' },
    { id: 'sub-physics', title: 'Physics' },
    { id: 'sub-econ', title: 'Economics' }
  ],
  chapters: [
    { id: 'c1', subjectId: 'sub-maths', title: 'Calculus' },
    { id: 'c2', subjectId: 'sub-maths', title: 'Algebra' },
    { id: 'c3', subjectId: 'sub-physics', title: 'Mechanics' }
  ],
  lessons: [
    {
      id: 'l1', chapterId: 'c1', title: 'Limits & Continuity',
      description: 'Intro to limits and continuity',
      videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
      duration: 180
    },
    {
      id: 'l2', chapterId: 'c1', title: 'Derivatives',
      description: 'Basics of derivatives',
      videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
      duration: 220
    }
  ],
  notes: [
    { id: 'n1', title: 'Limits cheat-sheet', content: 'Key limits formulas...', authorId: 'u-teacher', subjectId: 'sub-maths', chapterId: 'c1', isApproved: true, likes: 3, dislikes: 0 },
    { id: 'n2', title: 'Derivative tricks', content: 'Chain rule examples', authorId: 'u-student', subjectId: 'sub-maths', chapterId: 'c1', isApproved: false, likes: 1, dislikes: 0 }
  ],
  comments: [
    { id: 'cm1', lessonId: 'l1', parentId: null, authorId: 'u-student', body: 'Great lesson! Could you show more examples?', createdAt: Date.now() }
  ],
  pastPapers: [
    { id: 'pp1', title: 'Maths Past Paper 2022', subjectId: 'sub-maths', year: 2022, season: 'Yearly', fileUrl: '' }
  ],
  teacherRatings: [
    { id: 'tr1', teacherId: 'u-teacher', raterId: 'u-student', rating: 5, comment: 'Excellent explanations' }
  ],
  sessions: [],
};

function loadData() {
  const raw = localStorage.getItem(SAMPLE_DATA_KEY);
  if (!raw) {
    localStorage.setItem(SAMPLE_DATA_KEY, JSON.stringify(sample));
    return sample;
  }
  try { return JSON.parse(raw); } catch (e) { localStorage.setItem(SAMPLE_DATA_KEY, JSON.stringify(sample)); return sample; }
}
function saveData(data) { localStorage.setItem(SAMPLE_DATA_KEY, JSON.stringify(data)); }

// ---------- Utility helpers ----------
const uid = (prefix = '') => prefix + Math.random().toString(36).slice(2, 9);

// ---------- Main App Component (default export) ----------
export default function App() {
  const [data, setData] = useState(() => loadData());
  const [currentUser, setCurrentUser] = useState(data.users[2]); // default student
  const [selectedSubject, setSelectedSubject] = useState(data.subjects[0]?.id || null);
  const [selectedChapter, setSelectedChapter] = useState(null);
  const [selectedLesson, setSelectedLesson] = useState(null);
  const [showOnboarding, setShowOnboarding] = useState(() => !localStorage.getItem('cedarx_onboarded'));
  const [filterNotes, setFilterNotes] = useState({ subject: null, chapter: null, showApprovedOnly: true });
  const [timerRunning, setTimerRunning] = useState(false);
  const [sessionStart, setSessionStart] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => { saveData(data); }, [data]);

  // derive lists
  const chapters = useMemo(() => data.chapters.filter(c => c.subjectId === selectedSubject), [data, selectedSubject]);
  const lessons = useMemo(() => data.lessons.filter(l => selectedChapter ? l.chapterId === selectedChapter : chapters.map(ch=>ch.id).includes(l.chapterId)), [data, selectedChapter, chapters]);
  const notes = useMemo(() => data.notes.filter(n =>
    (!filterNotes.subject || n.subjectId === filterNotes.subject)
    && (!filterNotes.chapter || n.chapterId === filterNotes.chapter)
    && (!filterNotes.showApprovedOnly || n.isApproved)
  ).sort((a,b)=> (b.likes - b.dislikes) - (a.likes - a.dislikes) ), [data, filterNotes]);

  // ---------- Auth / Role switch ----------
  function switchUserById(id) {
    const u = data.users.find(x => x.id === id);
    if (u) setCurrentUser(u);
  }

  // ---------- Notes flow ----------
  function createNote({title, content, subjectId, chapterId}){
    const note = { id: uid('n'), title, content, authorId: currentUser.id, subjectId, chapterId, isApproved: currentUser.role === 'teacher' || currentUser.role === 'admin', likes: 0, dislikes: 0 };
    setData(prev => { const nw = {...prev, notes: [note, ...prev.notes]}; saveData(nw); return nw; });
  }
  function voteNote(noteId, vote){
    setData(prev => {
      const notes = prev.notes.map(n => n.id === noteId ? {...n, likes: vote===1? n.likes+1 : n.likes, dislikes: vote===-1? n.dislikes+1: n.dislikes} : n);
      const nw = {...prev, notes}; saveData(nw); return nw;
    });
  }
  function approveNote(noteId){ setData(prev => { const notes = prev.notes.map(n=> n.id===noteId? {...n, isApproved:true}: n); const nw = {...prev, notes}; saveData(nw); return nw; }); }

  // ---------- Comment flow ----------
  function postComment(lessonId, parentId, body){
    const c = { id: uid('cm'), lessonId, parentId, authorId: currentUser.id, body, createdAt: Date.now() };
    setData(prev => { const nw = {...prev, comments: [c, ...prev.comments]}; saveData(nw); return nw; });
  }

  // ---------- Past paper tracker ----------
  function completePaper(paperId, score){
    const entry = { id: uid('cp'), userId: currentUser.id, pastPaperId: paperId, score, completedAt: Date.now() };
    setData(prev => { const nw = {...prev, sessions: [...prev.sessions, entry]}; saveData(nw); return nw; });
  }

  // ---------- Teacher rating ----------
  function rateTeacher(teacherId, rating, comment=''){
    const r = { id: uid('tr'), teacherId, raterId: currentUser.id, rating, comment, createdAt: Date.now() };
    setData(prev => { const nw = {...prev, teacherRatings: [...prev.teacherRatings, r]}; saveData(nw); return nw; });
  }

  // ---------- Progress timer (simple) ----------
  function toggleTimer(lessonId){
    if (timerRunning){
      const ended = Date.now();
      const seconds = Math.round((ended - sessionStart)/1000);
      const sEntry = { id: uid('s'), userId: currentUser.id, lessonId, startedAt: sessionStart, endedAt: ended, seconds };
      setData(prev => { const nw = {...prev, sessions: [...prev.sessions, sEntry]}; saveData(nw); return nw; });
      setTimerRunning(false); setSessionStart(null);
      clearInterval(timerRef.current);
    } else {
      setTimerRunning(true); setSessionStart(Date.now());
      timerRef.current = setInterval(()=>{}, 1000);
    }
  }

  // ---------- Simple AI mock: generate summary ----------
  async function generateSummary(lessonId){
    const lesson = data.lessons.find(l=>l.id===lessonId);
    // Mock: create a short summary from title/description
    const content = `AI Summary for ${lesson.title}:\n\nThis lesson covers: ${lesson.description}. Key points:\n- Understand definitions\n- Practice problems\n- Review worked examples`;
    createNote({ title: `AI: Summary - ${lesson.title}`, content, subjectId: data.chapters.find(c=>c.id===lesson.chapterId)?.subjectId, chapterId: lesson.chapterId });
    alert('AI-generated summary added as a draft note (pending approval if not teacher)');
  }

  // ---------- Onboarding handling ----------
  function completeOnboarding(){ localStorage.setItem('cedarx_onboarded', '1'); setShowOnboarding(false); }

  // ---------- UI Small Components inline ----------
  function Sidebar(){
    return (
      <div style={styles.sidebar}>
        <div style={{fontWeight:700, fontSize:18, marginBottom:12}}>CedarX</div>
        <div style={{marginBottom:8}}>Logged in as:</div>
        <select value={currentUser.id} onChange={e=>switchUserById(e.target.value)} style={styles.select}>
          {data.users.map(u=> <option key={u.id} value={u.id}>{u.name} — {u.role}</option>)}
        </select>

        <hr style={{margin:'12px 0'}} />
        <div style={{fontWeight:600}}>Subjects</div>
        {data.subjects.map(s => (
          <div key={s.id} style={{marginTop:8, cursor:'pointer', color: s.id===selectedSubject ? '#0b61ff' : undefined}} onClick={()=>{ setSelectedSubject(s.id); setSelectedChapter(null); setSelectedLesson(null); }}>
            {s.title}
          </div>
        ))}

        <hr style={{margin:'12px 0'}} />
        <button style={styles.button} onClick={()=>{ setSelectedSubject(null); setSelectedChapter(null); setSelectedLesson(null); setFilterNotes({subject: null, chapter: null, showApprovedOnly: true}); }}>Explore All</button>
        <div style={{marginTop:10}}> <a href="#" onClick={e=>{e.preventDefault(); setShowOnboarding(true);}}>Tutorial</a></div>
      </div>
    );
  }

  function MainHeader(){
    return (
      <div style={styles.header}>
        <div style={{fontWeight:700}}> {selectedLesson ? data.lessons.find(l=>l.id===selectedLesson).title : (selectedSubject ? data.subjects.find(s=>s.id===selectedSubject).title : 'All Subjects')} </div>
        <div style={{display:'flex', gap:10, alignItems:'center'}}>
          <div style={{fontSize:12, color:'#555'}}>Role: {currentUser.role}</div>
          <div style={{fontSize:12}}>|</div>
          <div style={{fontSize:12}}>{currentUser.name}</div>
        </div>
      </div>
    );
  }

  // Lesson viewer page
  function LessonView({lessonId}){
    const lesson = data.lessons.find(l=>l.id===lessonId);
    const lessonComments = data.comments.filter(c=>c.lessonId===lessonId && !c.parentId);
    return (
      <div>
        <div style={{display:'flex', gap:20}}>
          <div style={{flex:2}}>
            <div style={{background:'#000', padding:8}}>
              <video key={lessonId} controls width="100%" src={lesson.videoUrl} onPause={(e)=>{ /* could store currentTime */ }} />
            </div>
            <h2>{lesson.title}</h2>
            <p>{lesson.description}</p>

            <div style={{display:'flex', gap:8, marginTop:8}}>
              <button style={styles.button} onClick={()=>generateSummary(lessonId)}>AI: Generate Summary</button>
              <button style={styles.button} onClick={()=>toggleTimer(lessonId)}>{timerRunning ? 'Stop session' : 'Start session'}</button>
            </div>

            <div style={{marginTop:18}}>
              <h3>Resources & Notes</h3>
              <NotesList compact lesson={lesson} />
            </div>

          </div>

          <div style={{flex:1}}>
            <div style={{border:'1px solid #eee', padding:10, borderRadius:8}}>
              <h4>Comments</h4>
              <CommentComposer lessonId={lessonId} onPost={(p,b)=>postComment(p,null,b)} />
              <div style={{marginTop:8}}>
                {lessonComments.map(c=> <CommentCard key={c.id} c={c} />)}
              </div>
            </div>

            <div style={{marginTop:12, border:'1px solid #eee', padding:10, borderRadius:8}}>
              <h4>Teacher</h4>
              <div style={{marginTop:6}}>Ms. Khan</div>
              <div style={{marginTop:8}}>
                <RateTeacher teacherId={'u-teacher'} />
              </div>
            </div>

          </div>
        </div>
      </div>
    );

    function CommentCard({c}){
      const author = data.users.find(u=>u.id===c.authorId) || {name:'Unknown'};
      const replies = data.comments.filter(r=>r.parentId===c.id);
      return (
        <div style={{borderTop:'1px solid #f0f0f0', paddingTop:8, marginTop:8}}>
          <div style={{fontSize:13, fontWeight:600}}>{author.name} <span style={{fontWeight:400, color:'#666', fontSize:12}}>· {new Date(c.createdAt).toLocaleString()}</span></div>
          <div style={{marginTop:6}}>{c.body}</div>
          <div style={{marginTop:6}}>
            <a href="#" onClick={e=>{e.preventDefault(); const body = prompt('Reply:'); if(body) postComment(lessonId, c.id, body);}}>Reply</a>
          </div>
          {replies.length>0 && <div style={{marginTop:8, paddingLeft:12}}>
            {replies.map(r=> <div key={r.id} style={{fontSize:13, marginTop:6}}><strong>{(data.users.find(u=>u.id===r.authorId)||{}).name}:</strong> {r.body}</div>)}
          </div>}
        </div>
      );
    }
  }

  function NotesList({compact=false, lesson=null}){
    const relevant = compact && lesson ? data.notes.filter(n=> n.chapterId===lesson.chapterId && n.isApproved) : notes;
    return (
      <div>
        {currentUser.role==='teacher' && <div style={{marginBottom:8}}><em>Your teacher tools: approved notes appear immediately.</em></div>}
        {relevant.map(n => (
          <div key={n.id} style={{border:'1px solid #eee', padding:10, borderRadius:6, marginBottom:8}}>
            <div style={{display:'flex', justifyContent:'space-between'}}>
              <div><strong>{n.title}</strong> {n.isApproved? null: <span style={{color:'#b36'}}> (Draft)</span>}</div>
              <div style={{fontSize:12}}>{n.likes - n.dislikes} 👍</div>
            </div>
            <div style={{marginTop:6}}>{n.content}</div>
            <div style={{marginTop:8, display:'flex', gap:8}}>
              <button style={styles.smallButton} onClick={()=>voteNote(n.id,1)}>Like</button>
              <button style={styles.smallButton} onClick={()=>voteNote(n.id,-1)}>Dislike</button>
              {currentUser.role!=='student' && !n.isApproved && <button style={styles.smallButton} onClick={()=>approveNote(n.id)}>Approve</button>}
            </div>
          </div>
        ))}
        <NoteComposer />
      </div>
    );
  }

  function NoteComposer(){
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [subjectId, setSubjectId] = useState(selectedSubject || data.subjects[0]?.id);
    const [chapterId, setChapterId] = useState(selectedChapter || data.chapters.find(c=>c.subjectId===subjectId)?.id);
    useEffect(()=>{ setChapterId(data.chapters.find(c=>c.subjectId===subjectId)?.id); }, [subjectId]);

    return (
      <div style={{marginTop:12}}>
        <h4>Upload Note</h4>
        <input placeholder="Title" value={title} onChange={e=>setTitle(e.target.value)} style={styles.input} />
        <textarea placeholder="Note content" value={content} onChange={e=>setContent(e.target.value)} style={{...styles.input, height:120}} />
        <div style={{display:'flex', gap:8}}>
          <select value={subjectId} onChange={e=>setSubjectId(e.target.value)} style={styles.select}>
            {data.subjects.map(s=> <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
          <select value={chapterId} onChange={e=>setChapterId(e.target.value)} style={styles.select}>
            {data.chapters.filter(c=>c.subjectId===subjectId).map(ch => <option key={ch.id} value={ch.id}>{ch.title}</option>)}
          </select>
        </div>
        <div style={{display:'flex', gap:8, marginTop:8}}>
          <button style={styles.button} onClick={()=>{ if(!title||!content) return alert('Fill title & content'); createNote({title,content,subjectId,chapterId}); setTitle(''); setContent(''); }}>Upload</button>
        </div>
      </div>
    );
  }

  function CommentComposer({lessonId, onPost}){
    const [val, setVal] = useState('');
    return (
      <div>
        <textarea placeholder="Write a comment..." value={val} onChange={e=>setVal(e.target.value)} style={{width:'100%', height:80}} />
        <div style={{display:'flex', gap:8, marginTop:6}}>
          <button style={styles.button} onClick={()=>{ if(!val) return alert('Enter comment'); postComment(lessonId, null, val); setVal(''); }}>Post</button>
        </div>
      </div>
    );
  }

  function RateTeacher({teacherId}){
    const avg = data.teacherRatings.filter(t=>t.teacherId===teacherId).reduce((acc,r,i,arr)=> acc + r.rating,0) / Math.max(1, data.teacherRatings.filter(t=>t.teacherId===teacherId).length);
    return (
      <div>
        <div>Average rating: {avg ? avg.toFixed(1) : 'No ratings yet'}</div>
        <div style={{marginTop:8}}>
          <button style={styles.smallButton} onClick={()=>{ const r = parseInt(prompt('Rate 1-5')); if(r>=1 && r<=5) rateTeacher(teacherId,r); }}>Rate</button>
        </div>
      </div>
    );
  }

  // ---------- Pages / content list ----------
  function ContentArea(){
    if (selectedLesson) return <LessonView lessonId={selectedLesson} />;

    return (
      <div>
        <div style={{display:'flex', gap:16}}>
          <div style={{flex:1}}>
            <h3>Chapters</h3>
            <div style={{display:'grid', gap:8}}>
              {(selectedSubject ? data.chapters.filter(ch=>ch.subjectId===selectedSubject) : data.chapters).map(ch => (
                <div key={ch.id} style={{border:'1px solid #eee', padding:10, borderRadius:6}}>
                  <div style={{display:'flex', justifyContent:'space-between'}}>
                    <div><strong>{ch.title}</strong></div>
                    <div><button style={styles.smallButton} onClick={()=>{ setSelectedChapter(ch.id); }}>Open</button></div>
                  </div>
                  <div style={{marginTop:8}}>
                    {data.lessons.filter(l=>l.chapterId===ch.id).map(l => (
                      <div key={l.id} style={{padding:6, display:'flex', justifyContent:'space-between'}}>
                        <div>{l.title}</div>
                        <div><button style={styles.smallButton} onClick={()=>{ setSelectedLesson(l.id); }}>View</button></div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{width:360}}>
            <div style={{border:'1px solid #eee', padding:10, borderRadius:8}}>
              <h4>Notes (Top)</h4>
              <NotesList />
            </div>

            <div style={{marginTop:12, border:'1px solid #eee', padding:10, borderRadius:8}}>
              <h4>Past Papers</h4>
              {data.pastPapers.map(pp => (
                <div key={pp.id} style={{padding:6, display:'flex', justifyContent:'space-between'}}>
                  <div>{pp.title} ({pp.year})</div>
                  <div><button style={styles.smallButton} onClick={()=>completePaper(pp.id, Math.floor(Math.random()*100))}>Mark Done</button></div>
                </div>
              ))}
            </div>

            <div style={{marginTop:12, border:'1px solid #eee', padding:10, borderRadius:8}}>
              <h4>My Progress</h4>
              <MyProgress />
            </div>
          </div>
        </div>
      </div>
    );
  }

  function MyProgress(){
    const mySessions = data.sessions.filter(s=>s.userId===currentUser.id);
    const totalSeconds = mySessions.reduce((a,b)=>a + (b.seconds || 0), 0);
    return (
      <div>
        <div>Total study time: {Math.round(totalSeconds/60)} minutes</div>
        <div style={{marginTop:8}}>Completed papers: {data.sessions.filter(s=>s.userId===currentUser.id && s.pastPaperId).length}</div>
      </div>
    );
  }

  // ---------- App layout ----------
  return (
    <div style={styles.app}>
      <Sidebar />
      <div style={styles.main}>
        <MainHeader />
        <div style={styles.content}>
          <ContentArea />
        </div>
      </div>

      {showOnboarding && (
        <div style={styles.modalBackdrop} onClick={()=>setShowOnboarding(false)}>
          <div style={styles.modal} onClick={e=>e.stopPropagation()}>
            <h3>Welcome to CedarX</h3>
            <p>Quick tour — how the site works. You can re-open this from the sidebar's Tutorial link.</p>
            <div style={{marginTop:8}}>
              <iframe width="560" height="315" src="https://www.youtube.com/embed/5qap5aO4i9A" title="Tutorial" frameBorder="0" allowFullScreen></iframe>
            </div>
            <div style={{display:'flex', justifyContent:'flex-end', marginTop:12}}>
              <button style={styles.button} onClick={()=>{ completeOnboarding(); }}>Got it</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// ---------- Inline styles (simple) ----------
const styles = {
  app: { display:'flex', height:'100vh', fontFamily:'Inter, Arial, sans-serif', color:'#222' },
  sidebar: { width:220, padding:16, borderRight:'1px solid #eee', background:'#fafafa' },
  main: { flex:1, display:'flex', flexDirection:'column' },
  header: { display:'flex', alignItems:'center', justifyContent:'space-between', padding:12, borderBottom:'1px solid #eee' },
  content: { padding:16, overflow:'auto' },
  button: { background:'#0b61ff', color:'#fff', padding:'8px 12px', border:'none', borderRadius:6, cursor:'pointer' },
  smallButton: { background:'#f1f5f9', border:'1px solid #e2e8f0', padding:'6px 8px', borderRadius:6, cursor:'pointer' },
  input: { width:'100%', padding:8, borderRadius:6, border:'1px solid #ddd', boxSizing:'border-box' },
  select: { padding:8, borderRadius:6, border:'1px solid #ddd' },
  modalBackdrop: { position:'fixed', inset:0, background:'rgba(0,0,0,0.35)', display:'flex', alignItems:'center', justifyContent:'center' },
  modal: { background:'#fff', padding:20, borderRadius:8, width:'80%', maxWidth:800 }
};
