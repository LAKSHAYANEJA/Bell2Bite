<script setup lang="ts">
import { ref } from "vue";
import { ArrowLeft, KeyRound, Mail, ShieldCheck, Store } from "lucide-vue-next";
import { partnerApi } from "../api";

const emit = defineEmits<{ (e: "authenticated", token: string): void }>();

type Mode = "login" | "register" | "verify" | "forgot" | "reset";
const mode = ref<Mode>("login");

const name = ref("");
const email = ref("");
const password = ref("");
const accountType = ref<"vendor" | "university_admin">("vendor");
const otp = ref("");
const newPassword = ref("");
const previewOtp = ref<string | null>(null);
const loading = ref(false);
const errorMsg = ref<string | null>(null);
const infoMsg = ref<string | null>(null);

async function submitLogin() {
  errorMsg.value = null;
  infoMsg.value = null;
  loading.value = true;
  try {
    const res = await partnerApi.login(email.value.trim(), password.value);
    emit("authenticated", res.access_token);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unable to sign in.";
    errorMsg.value = msg;
    if (msg.toLowerCase().includes("verify your email")) {
      mode.value = "verify";
    }
  } finally {
    loading.value = false;
  }
}

async function submitRegister() {
  errorMsg.value = null;
  infoMsg.value = null;
  loading.value = true;
  try {
    const res = await partnerApi.register({
      display_name: name.value.trim(),
      email: email.value.trim(),
      password: password.value,
      account_type: accountType.value,
    });
    previewOtp.value = res.preview_otp ?? null;
    infoMsg.value = res.message;
    mode.value = "verify";
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Could not register store account.";
  } finally {
    loading.value = false;
  }
}

async function submitVerify() {
  errorMsg.value = null;
  loading.value = true;
  try {
    const res = await partnerApi.verifyEmail(email.value.trim(), otp.value.trim());
    emit("authenticated", res.access_token);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Incorrect verification code.";
  } finally {
    loading.value = false;
  }
}

async function submitForgot() {
  errorMsg.value = null;
  loading.value = true;
  try {
    const res = await partnerApi.forgotPassword(email.value.trim());
    previewOtp.value = res.preview_otp ?? null;
    infoMsg.value = res.message;
    mode.value = "reset";
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Unable to send reset code.";
  } finally {
    loading.value = false;
  }
}

async function submitReset() {
  errorMsg.value = null;
  loading.value = true;
  try {
    const res = await partnerApi.resetPassword(email.value.trim(), otp.value.trim(), newPassword.value);
    emit("authenticated", res.access_token);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Password reset failed.";
  } finally {
    loading.value = false;
  }
}

async function resendVerification() {
  errorMsg.value = null;
  try {
    const res = await partnerApi.resendOtp(email.value.trim(), "vendor_verify");
    previewOtp.value = res.preview_otp ?? null;
    infoMsg.value = res.message;
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : "Unable to resend code.";
  }
}
</script>

<template>
  <div class="canopy" style="min-height: 100vh; padding: 24px; display: flex; align-items: center; justify-content: center">
    <div style="width: 100%; max-width: 980px; display: grid; grid-template-columns: repeat(auto-fit, minmax(310px, 1fr)); gap: 28px; align-items: center">
      <!-- Left Partner Overview -->
      <div style="color: #ffffff; display: grid; gap: 18px">
        <a href="/login" style="color: #b6f542; font-size: 13px; font-weight: 800; text-decoration: none; display: inline-flex; align-items: center; gap: 6px">
          <ArrowLeft :size="16" /> Back to Student App
        </a>
        <div style="display: flex; align-items: center; gap: 12px">
          <div style="width: 48px; height: 48px; border-radius: 16px; background: #ff5a1f; display: flex; align-items: center; justify-content: center">
            <Store :size="24" color="#ffffff" />
          </div>
          <div>
            <div style="font-size: 22px; font-weight: 900">Bell2Bite Partner Portal</div>
            <div style="font-size: 12px; color: #b6f542; font-weight: 700">Web Admin Desk for Campus Kitchens</div>
          </div>
        </div>
        <h1 style="margin: 0; font-size: 34px; font-weight: 900; line-height: 1.1">
          Run your Shop, Canteen, Restaurant or Food Booth live.
        </h1>
        <p style="margin: 0; font-size: 14px; color: #e2e8f0; line-height: 1.6">
          Publish daily specials, update break prep speeds, toggle busy rush mode, accept student pickup orders, and grant rights to your counter managers — right from your browser.
        </p>
        <div style="display: flex; flex-wrap: wrap; gap: 10px">
          <span class="pill" style="background: rgba(182, 245, 66, 0.2); color: #b6f542">Live Menu Sync</span>
          <span class="pill" style="background: rgba(255, 184, 0, 0.2); color: #ffb800">Role Rights Control</span>
          <span class="pill" style="background: rgba(255, 61, 127, 0.25); color: #ffffff">Pickup Order Queue</span>
        </div>
      </div>

      <!-- Right Partner Auth Form -->
      <div class="glass-card" style="padding: 28px; display: grid; gap: 16px">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap">
          <span class="pill" style="background: #fff0e8; color: #ff5a1f">Partner &amp; Owner Access</span>
          <div style="display: flex; gap: 6px">
            <button
              type="button"
              class="btn"
              :class="mode === 'login' ? 'btn-dark' : 'btn-outline'"
              @click="mode = 'login'; errorMsg = null"
            >
              Sign In
            </button>
            <button
              type="button"
              class="btn"
              :class="mode === 'register' ? 'btn-dark' : 'btn-outline'"
              @click="mode = 'register'; errorMsg = null"
            >
              Register Store
            </button>
          </div>
        </div>

        <div v-if="errorMsg" style="background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c; padding: 12px; border-radius: 14px; font-size: 12.5px; font-weight: 700">
          {{ errorMsg }}
        </div>
        <div v-if="infoMsg" style="background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; padding: 12px; border-radius: 14px; font-size: 12.5px; font-weight: 700">
          {{ infoMsg }}
        </div>
        <div v-if="previewOtp" style="background: rgba(182, 245, 66, 0.28); padding: 10px 14px; border-radius: 14px; font-size: 13px; font-weight: 800; color: #160b3b">
          Verification Code: <span style="letter-spacing: 0.2em; font-size: 16px; margin-left: 6px">{{ previewOtp }}</span>
        </div>

        <!-- Login Form -->
        <form v-if="mode === 'login'" @submit.prevent="submitLogin" style="display: grid; gap: 14px">
          <div>
            <label class="label">Business / Partner Email</label>
            <input v-model="email" type="email" required placeholder="owner@canteen.com" class="input" />
          </div>
          <div>
            <div style="display: flex; justify-content: space-between; align-items: center">
              <label class="label">Password</label>
              <button
                type="button"
                @click="mode = 'forgot'; errorMsg = null"
                style="background: none; border: none; color: #ff5a1f; font-size: 12px; font-weight: 800; cursor: pointer"
              >
                Forgot Password?
              </button>
            </div>
            <input v-model="password" type="password" required placeholder="Enter password" class="input" />
          </div>
          <button type="submit" :disabled="loading" class="btn btn-primary" style="width: 100%; padding: 13px">
            <ShieldCheck :size="16" /> {{ loading ? "Signing In..." : "Sign In to Partner Desk" }}
          </button>
        </form>

        <!-- Register Form (ONLY Name, Email, Password) -->
        <form v-else-if="mode === 'register'" @submit.prevent="submitRegister" style="display: grid; gap: 14px">
          <p style="margin: 0; font-size: 12px; color: #64748b; font-weight: 600">
            Enter your name, email &amp; password first. After verifying, you can search any campus or village address.
          </p>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px">
            <button
              type="button"
              class="btn"
              :class="accountType === 'vendor' ? 'btn-dark' : 'btn-outline'"
              @click="accountType = 'vendor'"
            >
              Shop / Canteen Owner
            </button>
            <button
              type="button"
              class="btn"
              :class="accountType === 'university_admin' ? 'btn-dark' : 'btn-outline'"
              @click="accountType = 'university_admin'"
            >
              University Main Admin
            </button>
          </div>
          <div>
            <label class="label">Owner or Manager Name</label>
            <input v-model="name" type="text" required minlength="2" placeholder="e.g., Rajesh Verma" class="input" />
          </div>
          <div>
            <label class="label">Business Email</label>
            <input v-model="email" type="email" required placeholder="shop@campusfood.com" class="input" />
          </div>
          <div>
            <label class="label">Password (min 8 characters)</label>
            <input v-model="password" type="password" required minlength="8" placeholder="Create strong password" class="input" />
          </div>
          <button type="submit" :disabled="loading" class="btn btn-primary" style="width: 100%; padding: 13px">
            <Mail :size="16" /> {{ loading ? "Sending Code..." : "Send Email Verification OTP" }}
          </button>
        </form>

        <!-- Verify Email OTP -->
        <form v-else-if="mode === 'verify'" @submit.prevent="submitVerify" style="display: grid; gap: 14px">
          <p style="margin: 0; font-size: 12.5px; color: #475569; font-weight: 600">
            Enter the 6-digit verification code sent to <strong>{{ email }}</strong>.
          </p>
          <input v-model="otp" type="text" maxlength="6" required placeholder="000000" class="input" style="text-align: center; letter-spacing: 0.45em; font-size: 20px; font-weight: 900" />
          <div style="display: flex; gap: 10px">
            <button type="button" class="btn btn-outline" @click="resendVerification">Resend Code</button>
            <button type="submit" :disabled="loading || otp.length !== 6" class="btn btn-dark" style="flex: 1">
              {{ loading ? "Verifying..." : "Verify & Setup Store" }}
            </button>
          </div>
        </form>

        <!-- Forgot Password Request -->
        <form v-else-if="mode === 'forgot'" @submit.prevent="submitForgot" style="display: grid; gap: 14px">
          <div>
            <label class="label">Partner Email Address</label>
            <input v-model="email" type="email" required placeholder="owner@canteen.com" class="input" />
          </div>
          <button type="submit" :disabled="loading" class="btn btn-dark" style="width: 100%">
            <KeyRound :size="16" /> {{ loading ? "Sending OTP..." : "Send Reset Code to Email" }}
          </button>
        </form>

        <!-- Reset Password with OTP -->
        <form v-else @submit.prevent="submitReset" style="display: grid; gap: 14px">
          <div>
            <label class="label">6-Digit OTP from Email</label>
            <input v-model="otp" type="text" maxlength="6" required placeholder="000000" class="input" style="text-align: center; letter-spacing: 0.4em; font-weight: 900" />
          </div>
          <div>
            <label class="label">New Password (min 8 chars)</label>
            <input v-model="newPassword" type="password" required minlength="8" placeholder="New password" class="input" />
          </div>
          <button type="submit" :disabled="loading" class="btn btn-primary" style="width: 100%">
            {{ loading ? "Resetting..." : "Update Password & Sign In" }}
          </button>
        </form>
      </div>
    </div>
  </div>
</template>
