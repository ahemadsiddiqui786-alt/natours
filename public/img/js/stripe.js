/* eslint-disable */
import axios from 'axios';
import { showAlert } from './alerts';

export const bookTour = async tourId => {
    try{
        // 1) Get checkout session from API
        const session = await axios(`/api/v1/bookings/checkout-session/${tourId}`);

        // 2) Redirect the user to the Stripe-hosted Checkout page
        window.location.assign(session.data.session.url);
    }catch(err){
        console.log(err);
        const message = (err.response && err.response.data && err.response.data.message) || err.message || 'Something went wrong while booking the tour';
        showAlert('error', message);
    }
    
};