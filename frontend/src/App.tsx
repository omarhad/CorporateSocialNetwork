import PrivateRoute from './components/PrivateRoute';
import React from 'react';
import { BrowserRouter as Router, Route, Routes, useLocation } from 'react-router-dom';
import UserList from "./pages/UserList";
import Home from "./pages/Home";
import Profile from "./pages/Profile";
import NavBar from "./components/NavBar";
import { ThemeProvider } from '@mui/material/styles';
import { AuthProvider, useAuth } from './components/AuthContext';
import LoginPage from './pages/LoginPage';
import theme from "./config/theme";

function PageNav() {
    const { pathname } = useLocation();
    const { token } = useAuth();
    return pathname === '/login' || (pathname === '/' && token) ? null : <NavBar />;
}

const App: React.FC = () => {
    return (
        <ThemeProvider theme={theme}>
            <AuthProvider>
                <Router>
                    <div className="App">
                        <PageNav />
                        <Routes>
                            <Route element={<PrivateRoute />}>
                                <Route path="/" element={<Home />} />
                                <Route path="/profile" element={<Profile />} />
                                <Route path="/users" element={<UserList />} />
                            </Route>
                            <Route path="/login" element={<LoginPage />} />
                        </Routes>
                    </div>
                </Router>
            </AuthProvider>
        </ThemeProvider>
        );
};

export default App;
