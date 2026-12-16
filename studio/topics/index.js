// Every video the Studio can make.
import commercial from './commercial.js';
import commercialFull from './commercial-full.js';
import tutorialSignup from './tutorial-signup.js';
import film from './film.js';
import studentTour from './student-tour.js';
import teacherTour from './teacher-tour.js';
import parentTour from './parent-tour.js';
import partnerTour from './partner-tour.js';
import tutorDiagram from './tutor-diagram.js';
import tutorBoard from './tutor-board.js';
import tutorExperiment from './tutor-experiment.js';

export const TOPICS = { commercial, [commercialFull.id]: commercialFull, [tutorialSignup.id]: tutorialSignup, [film.id]: film, [studentTour.id]: studentTour, [teacherTour.id]: teacherTour, [parentTour.id]: parentTour, [partnerTour.id]: partnerTour, [tutorDiagram.id]: tutorDiagram, [tutorBoard.id]: tutorBoard, [tutorExperiment.id]: tutorExperiment };
