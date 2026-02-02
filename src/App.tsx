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
                <Route path="/project/new" element={<NewProjectSelection />} />
                <Route path="/project/new/upload" element={<UploadProject />} />
                <Route path="/project/new/connect" element={<ConnectRepository />} />
            </Routes>
        </Router>
    );
}

export default App;
