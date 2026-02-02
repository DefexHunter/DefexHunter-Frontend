import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './pages/Home/Home';
import Dashboard from './pages/Dashboard/Dashboard';
import Login from './pages/Login/Login';
import SignUp from './pages/SignUp/SignUp';
import ResetPassword from './pages/ResetPassword/ResetPassword';
import Project from './pages/Project/Project';
import Analytics from './pages/Analytics/Analytics';
import Reports from './pages/Reports/Reports';
import Settings from './pages/Settings/Settings';
import NewProjectSelection from './pages/Project/NewProjectSelection';
import UploadProject from './pages/Project/UploadProject';
import ConnectRepository from './pages/Project/ConnectRepository';
import ProjectDetails from './pages/Project/ProjectDetails';
import MetricsResults from './pages/Project/MetricsResults';
import DefectPrediction from './pages/Project/DefectPrediction';
import ModuleAnalysis from './pages/Project/ModuleAnalysis';
import StaticAnalysis from './pages/Project/StaticAnalysis';
import VisualAnalyzer from './pages/Project/VisualAnalyzer';
import TextualAnalyzer from './pages/Project/TextualAnalyzer';

import Profile from './pages/Profile/Profile';

function App() {
    return (
        <Router>
            <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<SignUp />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/project" element={<Project />} />
                <Route path="/analytics" element={<Analytics />} />
                <Route path="/reports" element={<Reports />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/project/new" element={<NewProjectSelection />} />
                <Route path="/project/new/upload" element={<UploadProject />} />
                <Route path="/project/new/connect" element={<ConnectRepository />} />
                <Route path="/project/:id" element={<ProjectDetails />} />
                <Route path="/project/:id/metrics" element={<MetricsResults />} />
                <Route path="/project/:id/predictions" element={<DefectPrediction />} />
                <Route path="/project/:id/analysis/:module" element={<ModuleAnalysis />} />
                <Route path="/project/:id/static-analysis" element={<StaticAnalysis />} />
                <Route path="/project/:id/visual-analyzer" element={<VisualAnalyzer />} />
                <Route path="/project/:id/textual-analyzer" element={<TextualAnalyzer />} />
            </Routes>
        </Router>
    );
}

export default App;
