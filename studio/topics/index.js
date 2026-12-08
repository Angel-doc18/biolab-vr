// Every video the Studio can make.
import commercial from './commercial.js';
import commercialFull from './commercial-full.js';
import tutorialSignup from './tutorial-signup.js';
import film from './film.js';
import studentTour from './student-tour.js';

export const TOPICS = { commercial, [commercialFull.id]: commercialFull, [tutorialSignup.id]: tutorialSignup, [film.id]: film, [studentTour.id]: studentTour };
