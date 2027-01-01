import {countSite} from '../hooks/audience';
import {useEffect} from 'react';
import ReelGuide from './ReelGuide';
import {guidePath} from '../reelGuide.mjs';
import Seo from '../Seo.jsx';
import { lazy, Suspense } from 'react';
import Loader from '../components/Loader';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Layout from '../components/Layout';
import Home from './Home';
import Explore from './Explore';
const ReelDirectory=lazy(()=>import('./ReelDirectory'));
const Editor=lazy(()=>import('./Editor'));
const StudioEditor=lazy(()=>import('./Editor').then(m=>({default:m.StudioEditor})));
const Compatibility=lazy(()=>import('./Compatibility'));
const Studio=lazy(()=>import('./Studio'));
import { About, Privacy, Terms } from './Legal';
const PhotoHome=lazy(()=>import('../photo/PhotoHome'));
const PhotoEditor=lazy(()=>import('../photo/PhotoEditor'));
const Admin = lazy(() => import('./Admin')); // admin code is never shipped to normal visitors
export default function App() {
    useEffect(()=>{countSite('load')},[]);
    return (<BrowserRouter><Seo/><Suspense fallback={<Loader/>}><Routes><Route element={<Layout />}>
    <Route index element={<Home />}/><Route path="reels/*" element={<ReelDirectory/>}/><Route path={guidePath} element={<ReelGuide/>}/><Route path="photo" element={<PhotoHome />}/><Route path="explore" element={<Explore />}/><Route path="studio" element={<Studio />}/><Route path="admin" element={<Suspense fallback={<Loader/>}><Admin /></Suspense>}/><Route path="creator" element={<Suspense fallback={<Loader/>}><Admin /></Suspense>}/>
    <Route path="compatibility" element={<Compatibility/>}/><Route path="about" element={<About />}/><Route path="privacy" element={<Privacy />}/><Route path="terms" element={<Terms />}/>
  </Route>
  {/* the editors are full-screen apps: no site header or footer, so every pixel is the editor */}
  <Route path="editor/:id" element={<Editor />}/><Route path="studio/:pid" element={<StudioEditor />}/><Route path="photo/:pid" element={<PhotoEditor />}/><Route path="*" element={<div className="prose"><h1>Page not found</h1><a href="/">Back to EditMinute</a></div>}/></Routes></Suspense></BrowserRouter>);
}
