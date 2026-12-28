// ─── FIREBASE CONFIGURATION ───────────────────────────────
// IMPORTANT: You must replace this object with your actual Firebase config!
const firebaseConfig = {
    apiKey: "AIzaSyDmjXQDTZl_79LEvpP1jNrXrENQSgohr7s",
    authDomain: "sentinel-63009.firebaseapp.com",
    projectId: "sentinel-63009",
    storageBucket: "sentinel-63009.firebasestorage.app",
    messagingSenderId: "979098579301",
    appId: "1:979098579301:web:78378e6f2f1c106960f18c",
    measurementId: "G-0NS1767F0J"
};

// Initialize Firebase
if (firebaseConfig.apiKey === "YOUR_API_KEY") {
    console.error("Firebase is not configured! Please update auth.js with your keys.");
    document.getElementById("auth-error").innerText = "Admin Setup Required: Please add Firebase keys to auth.js";
    document.getElementById("auth-error").style.display = "block";
} else {
    firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const googleProvider = new firebase.auth.GoogleAuthProvider();
const githubProvider = new firebase.auth.GithubAuthProvider();

// ─── UI ELEMENTS ──────────────────────────────────────────
const loginOverlay = document.getElementById("login-overlay");
const appContainer = document.getElementById("app-container");
const userProfilePic = document.getElementById("user-profile-pic");
const chatLogoutBtn = document.getElementById("chat-logout-btn");
const authErrorEl = document.getElementById("auth-error");

function showAuthError(message) {
    if (!authErrorEl) return;
    authErrorEl.innerText = message;
    authErrorEl.style.display = "block";
}

function clearAuthError() {
    if (!authErrorEl) return;
    authErrorEl.innerText = "";
    authErrorEl.style.display = "none";
}

// ─── AUTH STATE LISTENER ──────────────────────────────────
auth.onAuthStateChanged((user) => {
    if (user) {
        console.log("User is signed in:", user.email);
        clearAuthError();
        if (loginOverlay) loginOverlay.style.display = "none";

        if (userProfilePic) {
            userProfilePic.src = user.photoURL || "";
            userProfilePic.style.display = user.photoURL ? "block" : "none";
            userProfilePic.title = `Logged in as ${user.email}\nClick to logout`;
        }
        if (chatLogoutBtn) {
            chatLogoutBtn.style.display = "inline-flex";
            chatLogoutBtn.title = `Signed in as ${user.email || "user"} — Click to logout`;
        }
    } else {
        console.log("User is signed out.");
        if (loginOverlay) loginOverlay.style.display = "flex";

        if (userProfilePic) {
            userProfilePic.style.display = "none";
        }
        if (chatLogoutBtn) {
            chatLogoutBtn.style.display = "none";
        }
    }
});

// ─── LOGIN FUNCTIONS ──────────────────────────────────────
async function signInWithProvider(provider) {
    if (firebaseConfig.apiKey === "YOUR_API_KEY") return;
    clearAuthError();
    try {
        await auth.signInWithPopup(provider);
    } catch (error) {
        console.error("Auth Popup Error:", error);
        if (error.code === "auth/popup-blocked") {
            showAuthError("Popup blocked — redirecting to sign-in...");
            try {
                await auth.signInWithRedirect(provider);
            } catch (redirectErr) {
                showAuthError(redirectErr.message || "Sign-in failed.");
            }
        } else if (error.code === "auth/unauthorized-domain") {
            showAuthError(`Domain "${window.location.hostname}" is not authorized in Firebase Console → Authentication → Settings → Authorized domains.`);
        } else if (error.code === "auth/popup-closed-by-user") {
            showAuthError("Sign-in cancelled. Click a button above to try again.");
        } else {
            showAuthError(error.message || "Authentication failed.");
        }
    }
}

function signInWithGoogle() {
    signInWithProvider(googleProvider);
}

function signInWithGitHub() {
    signInWithProvider(githubProvider);
}

// Handle redirect fallback results and errors
auth.getRedirectResult().then((result) => {
    if (result && result.credential) {
        console.log("Redirect Sign-In Successful");
        clearAuthError();
    }
}).catch((error) => {
    console.error("Auth Redirect Error:", error);
    showAuthError(error.message || "Redirect sign-in failed.");
});

function signOut() {
    auth.signOut().then(() => {
        console.log("Signed out successfully.");
    }).catch((error) => {
        console.error("Sign Out Error:", error);
    });
}

// Add logout listener to profile pic if it exists
if (userProfilePic) {
    userProfilePic.addEventListener("click", () => {
        if (confirm("Are you sure you want to log out?")) {
            signOut();
        }
    });
}
