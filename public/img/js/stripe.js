/* eslint-disable */
import axios from 'axios';
import { showAlert } from './alerts';

export const bookTour = async tourId => {
    try{
        // 1) Get checkout session from API
        const session = await axios(`/api/v1/bookings/checkout-session/${tourId}`);

        // 2) Redirect the user to the Stripe-hosted Checkout page
        await stripe.redirectToCheckout({
            sessionId: session.data.session.id
        });
    }catch(err){
        console.log(err);
        showAlert('error', err);
    }
    
};