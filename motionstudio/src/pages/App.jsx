import { lazy, Suspense } from 'react';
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
    return (<BrowserRouter><Routes><Route element={<Layout />}>
    <Route index element={<Home />}/><Route path="photo" element={<PhotoHome />}/><Route path="explore" element={<Explore />}/><Route path="studio" element={<Studio />}/><Route path="admin" element={<Suspense fallback={null}><Admin /></Suspense>}/><Route path="creator" element={<Suspense fallback={null}><Admin /></Suspense>}/>
    <Route path="about" element={<About />}/><Route path="privacy" element={<Privacy />}/><Route path="terms" element={<Terms />}/>
  </Route>
  {/* the editors are full-screen apps: no site header or footer, so every pixel is the editor */}
  <Route path="editor/:id" element={<Editor />}/><Route path="studio/:pid" element={<StudioEditor />}/><Route path="photo/:pid" element={<PhotoEditor />}/></Routes></BrowserRouter>);
}
