import { lazy, Suspense, useEffect, useState } from 'react';
import Loader from '../components/Loader';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Layout from '../components/Layout';
import Home from './Home';
import Explore from './Explore';
import Editor, { StudioEditor } from './Editor';
import Studio from './Studio';
import { About, Privacy, Terms } from './Legal';
import PhotoHome from '../photo/PhotoHome';
import PhotoEditor from '../photo/PhotoEditor';
const Admin = lazy(() => import('./Admin')); // admin code is never shipped to normal visitors
export default function App() {
    const [boot, setBoot] = useState(true);
    useEffect(() => { // splash until the fonts are ready, never longer than 3 s
        const done = () => setBoot(false), cap = setTimeout(done, 3000);
        Promise.all([document.fonts?.ready, new Promise(r => setTimeout(r, 1200))]).then(done);
        return () => clearTimeout(cap);
    }, []);
    return (<>{boot && <Loader full text="Getting your studio ready…"/>}<BrowserRouter><Routes><Route element={<Layout />}>
    <Route index element={<Home />}/><Route path="photo" element={<PhotoHome />}/><Route path="explore" element={<Explore />}/><Route path="studio" element={<Studio />}/><Route path="admin" element={<Suspense fallback={<Loader/>}><Admin /></Suspense>}/><Route path="creator" element={<Suspense fallback={<Loader/>}><Admin /></Suspense>}/>
    <Route path="about" element={<About />}/><Route path="privacy" element={<Privacy />}/><Route path="terms" element={<Terms />}/>
  </Route>
  {/* the editors are full-screen apps: no site header or footer, so every pixel is the editor */}
  <Route path="editor/:id" element={<Editor />}/><Route path="studio/:pid" element={<StudioEditor />}/><Route path="photo/:pid" element={<PhotoEditor />}/></Routes></BrowserRouter></>);
}
