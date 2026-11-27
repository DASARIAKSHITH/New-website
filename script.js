document.addEventListener('DOMContentLoaded', () => {
    const phoneForm = document.getElementById('phone-form');
    const otpForm = document.getElementById('otp-form');
    const successMessage = document.getElementById('success-message');
    const phoneInput = document.getElementById('phone');
    const displayPhone = document.getElementById('display-phone');
    const backBtn = document.getElementById('back-btn');
    const otpBoxes = document.querySelectorAll('.otp-box');
    const errorMessage = document.getElementById('error-message');
    const sendOtpBtn = document.getElementById('send-otp-btn');

    // Phone Format for Indian Numbers (+91)
    phoneInput.addEventListener('input', function(e) {
        let x = e.target.value.replace(/\D/g, '');
        e.target.value = '+' + x;
    });

    // Handle Phone Submit
    phoneForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const phoneVal = phoneInput.value;
        if (phoneVal.length >= 10) {
            sendOtpBtn.innerHTML = 'Sending...';
            sendOtpBtn.disabled = true;

            try {
                const response = await fetch('http://localhost:3000/api/send-otp', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ phone: phoneVal })
                });

                const data = await response.json();

                if (data.success) {
                    displayPhone.textContent = phoneVal;
                    phoneForm.classList.remove('active');
                    setTimeout(() => {
                        otpForm.classList.add('active');
                        otpForm.classList.remove('hidden');
                        otpBoxes[0].focus();
                    }, 300);
                } else {
                    alert('Failed to send OTP: ' + data.message);
                }
            } catch (error) {
                console.error("Error connecting to simulated server:", error);
                alert('Could not connect to the simulated backend server. Is it running?');
            } finally {
                sendOtpBtn.innerHTML = 'Send OTP <span class="arrow">→</span>';
                sendOtpBtn.disabled = false;
            }
        }
    });

    // Back Button
    backBtn.addEventListener('click', () => {
        otpForm.classList.remove('active');
        otpForm.classList.add('hidden');
        errorMessage.classList.add('error-hidden');
        errorMessage.style.display = 'none';
        
        sendOtpBtn.innerHTML = 'Send OTP <span class="arrow">→</span>';
        sendOtpBtn.disabled = false;

        // clear otps
        otpBoxes.forEach(box => box.value = '');
        
        setTimeout(() => {
            phoneForm.classList.add('active');
        }, 300);
    });

    // OTP Input Logic (auto advance)
    otpBoxes.forEach((box, index) => {
        box.addEventListener('input', (e) => {
            e.target.value = e.target.value.replace(/[^0-9]/g, '');
            if (e.target.value.length === 1) {
                if (index < otpBoxes.length - 1) {
                    otpBoxes[index + 1].focus();
                }
            }
        });

        box.addEventListener('keydown', (e) => {
            if (e.key === 'Backspace' && e.target.value === '' && index > 0) {
                otpBoxes[index - 1].focus();
            }
        });
    });

    // Handle OTP Submit
    otpForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        let otpVal = '';
        otpBoxes.forEach(box => otpVal += box.value);
        const phoneVal = phoneInput.value;

        if (otpVal.length === 6) {
            try {
                const response = await fetch('http://localhost:3000/api/verify-otp', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ phone: phoneVal, otp: otpVal })
                });

                const data = await response.json();

                if (data.success) {
                    // User signed in successfully.
                    errorMessage.classList.add('error-hidden');
                    errorMessage.style.display = 'none';
                    
                    otpForm.classList.remove('active');
                    otpForm.classList.add('hidden');
                    
                    document.querySelector('.title').style.display = 'none';
                    document.querySelector('.subtitle').style.display = 'none';
                    
                    setTimeout(() => {
                        successMessage.classList.remove('hidden');
                        successMessage.classList.add('active');
                    }, 300);

                    // Redirect to dashboard after 2 seconds
                    setTimeout(() => {
                        window.location.href = 'dashboard.html';
                    }, 2000);

                } else {
                    // User couldn't sign in
                    errorMessage.classList.remove('error-hidden');
                    errorMessage.style.display = 'block';
                    errorMessage.textContent = data.message || 'Invalid OTP. Please try again.';
                    
                    otpBoxes.forEach(box => {
                        box.style.animation = 'shake 0.5s';
                        setTimeout(() => box.style.animation = '', 500);
                    });
                }
            } catch (error) {
                console.error("Error verifying OTP:", error);
                alert("Error connecting to server to verify OTP.");
            }
        }
    });

    // --- Rich Aesthetics Features ---
    
    // 1. Kinetic Text (Welcome Back)
    const titleEl = document.querySelector('.title');
    if (titleEl) {
        const text = titleEl.textContent;
        titleEl.textContent = '';
        [...text].forEach((char, i) => {
            const span = document.createElement('span');
            span.textContent = char === ' ' ? '\u00A0' : char;
            span.style.animationDelay = `${i * 0.05}s`;
            span.className = 'kinetic-char';
            titleEl.appendChild(span);
        });
    }

    // 2. Mouse Parallax for background shapes
    document.addEventListener('mousemove', (e) => {
        const shapes = document.querySelectorAll('.shape');
        const x = (window.innerWidth - e.pageX * 2) / 100;
        const y = (window.innerHeight - e.pageY * 2) / 100;
        
        shapes.forEach((shape, index) => {
            const speed = (index + 1) * 1.5;
            // use translate3d for better performance
            shape.style.transform = `translate3d(${x * speed}px, ${y * speed}px, 0)`;
        });
    });
});
