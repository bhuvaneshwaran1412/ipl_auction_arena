import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_OUT = path.resolve(__dirname, '../data/players.seed.json');

const RAW_CSV = `1,M1,Virat Kohli,Batter,Indian,Yes,RCB,₹2 Cr
2,M1,Rohit Sharma,Batter,Indian,Yes,MI,₹2 Cr
3,M1,Jasprit Bumrah,Fast Bowler,Indian,Yes,MI,₹2 Cr
4,M1,Shubman Gill,Batter,Indian,Yes,GT,₹2 Cr
5,M1,Sanju Samson,Wicketkeeper,Indian,Yes,CSK,₹2 Cr
6,M1,Heinrich Klaasen,Wicketkeeper,OS,Yes,SRH,₹2 Cr
7,M1,Rashid Khan,Spinner,Indian,Yes,GT,₹2 Cr
8,M1,Hardik Pandya,All-rounder,Indian,Yes,PBKS,₹2 Cr
9,M1,Suryakumar Yadav,Batter,Indian,Yes,MI,₹2 Cr
10,M1,Abhishek Sharma,Batter,Indian,Yes,SRH,₹2 Cr
11,M2,Yashasvi Jaiswal,Batter,Indian,Yes,RR,₹2 Cr
12,M2,Shreyas Iyer,Batter,Indian,Yes,PBKS,₹2 Cr
13,M2,Rishabh Pant,Wicketkeeper,Indian,Yes,DC,₹2 Cr
14,M2,Nicholas Pooran,Wicketkeeper,OS,Yes,LSG,₹2 Cr
15,M2,Jos Buttler,Wicketkeeper,OS,Yes,GT,₹2 Cr
16,M2,Sunil Narine,All-rounder,OS,Yes,KKR,₹2 Cr
17,M2,Pat Cummins,Fast Bowler,OS,Yes,SRH,₹2 Cr
18,M2,KL Rahul,Batter,Indian,Yes,DC,₹2 Cr
19,M2,Arshdeep Singh,Fast Bowler,Indian,Yes,MI,₹2 Cr
20,M2,Matheesha Pathirana,Fast Bowler,OS,Yes,MI,₹2 Cr
21,BA1,Ruturaj Gaikwad,Batter,Indian,Yes,CSK,₹2 Cr
22,BA1,Tilak Varma,Batter,Indian,Yes,MI,₹2 Cr
23,BA1,Tim David,Batter,OS,Yes,RCB,₹2 Cr
24,BA1,Rinku Singh,Batter,Indian,Yes,KKR,₹2 Cr
25,BA1,Vaibhav Sooryavanshi,Batter,Indian,Yes,RR,₹2 Cr
26,BA1,Sai Sudharsan,Batter,Indian,Yes,GT,₹2 Cr
27,BA1,Devon Conway,Batter,OS,Yes,Unsold,₹2 Cr
28,BA1,Dewald Brevis,Batter,OS,Yes,CSK,₹1 Cr
29,BA1,Nitish Rana,Batter,Indian,Yes,CSK,₹1 Cr
30,BA1,Sherfane Rutherford,Batter,OS,Yes,MI,₹1 Cr
31,BA1,Rajat Patidar,Batter,Indian,Yes,RCB,₹1 Cr
32,AL1,Shivam Dube,All-rounder,Indian,Yes,CSK,₹2 Cr
33,AL1,Will Jacks,All-rounder,OS,Yes,MI,₹2 Cr
34,AL1,Mitch Santner,All-rounder,OS,Yes,MI,₹2 Cr
35,AL1,Krunal Pandya,All-rounder,Indian,Yes,RCB,₹2 Cr
36,AL1,Romario Shepherd,All-rounder,OS,Yes,RCB,₹2 Cr
37,AL1,Venkatesh Iyer,All-rounder,Indian,Yes,RCB,₹2 Cr
38,AL1,Cameron Green,All-rounder,OS,Yes,KKR,₹2 Cr
39,AL1,Ben Stokes,All-rounder,OS,Yes,KKR,₹2 Cr
40,AL1,Ravindra Jadeja,All-rounder,Indian,Yes,RR,₹2 Cr
41,WK1,Quinton de Kock,Wicketkeeper,OS,Yes,MI,₹2 Cr
42,WK1,Phil Salt,Wicketkeeper,OS,Yes,RCB,₹2 Cr
43,WK1,Ishan Kishan,Wicketkeeper,Indian,Yes,SRH,₹2 Cr
44,WK1,Josh Inglis,Wicketkeeper,OS,Yes,LSG,₹2 Cr
45,WK1,Rahmanullah Gurbaz,Wicketkeeper,OS,Yes,Unsold,₹2 Cr
46,WK1,Ryan Rickelton,Wicketkeeper,OS,Yes,MI,₹1 Cr
47,WK1,Jitesh Sharma,Wicketkeeper,Indian,Yes,RCB,₹1 Cr
48,WK1,Finn Allen,Wicketkeeper,OS,Yes,KKR,₹1 Cr
49,FA1,Avesh Khan,Fast Bowler,Indian,Yes,CSK,₹2 Cr
50,FA1,Josh Hazlewood,Fast Bowler,OS,Yes,RCB,₹2 Cr
51,FA1,Bhuvneshwar Kumar,Fast Bowler,Indian,Yes,RCB,₹2 Cr
52,FA1,Harshit Rana,Fast Bowler,Indian,Yes,KKR,₹2 Cr
53,FA1,Jofra Archer,Fast Bowler,OS,Yes,RR,₹2 Cr
54,FA1,Mohammad Shami,Fast Bowler,Indian,Yes,RR,₹2 Cr
55,FA1,Sonny Baker,Fast Bowler,OS,Yes,DC,₹2 Cr
56,FA1,Trent Boult,Fast Bowler,OS,Yes,PBKS,₹2 Cr
57,FA1,Mayank Yadav,Fast Bowler,Indian,Yes,LSG,₹2 Cr
58,FA1,Deepak Chahar,Fast Bowler,Indian,Yes,LSG,₹2 Cr
59,SP1,Noor Ahmad,Spinner,OS,Yes,CSK,₹2 Cr
60,SP1,Varun Chakaravarthy,Spinner,Indian,Yes,KKR,₹2 Cr
61,SP1,Ravi Bishnoi,Spinner,Indian,Yes,RR,₹2 Cr
62,SP1,Yuzvendra Chahal,Spinner,Indian,Yes,PBKS,₹2 Cr
63,SP1,Kuldeep Yadav,Spinner,Indian,Yes,LSG,₹2 Cr
64,SP1,Mujeeb Ur Rahman,Spinner,OS,Yes,Unsold,₹2 Cr
65,SP1,Akeal Hosein,Spinner,OS,Yes,CSK,₹1 Cr
66,SP1,Rahul Chahar,Spinner,Indian,Yes,CSK,₹1 Cr
67,SP1,Sai Kishore,Spinner,Indian,Yes,GT,₹1 Cr
68,SP1,Allah Mohammad Ghazanfar,Spinner,OS,Yes,Unsold,₹1 Cr
69,SP1,Maheesh Theekshana,Spinner,OS,Yes,Unsold,₹1 Cr
70,SP1,Suyash Sharma,Spinner,Indian,Yes,RCB,₹75 L
71,SP1,Arab Gul,Spinner,OS,Yes,Unsold,₹75 L
72,UBA1,Ayush Mhatre,Batter,Indian,No,CSK,₹40 L
73,UBA1,Naman Dhir,Batter,Indian,No,MI,₹40 L
74,UBA1,Shahrukh Khan,Batter,Indian,No,RCB,₹40 L
75,UBA1,Angkrish Raghuvanshi,Batter,Indian,No,KKR,₹40 L
76,UBA1,Nehal Wadhera,Batter,Indian,No,KKR,₹40 L
77,UBA1,Ramandeep Singh,Batter,Indian,No,KKR,₹40 L
78,UBA1,Shubham Dubey,Batter,Indian,No,RR,₹40 L
79,UBA1,Lhuan-dre Pretorius,Batter,OS,No,RR,₹40 L
80,UBA1,Aniket Verma,Batter,Indian,No,SRH,₹40 L
81,UBA1,Ravichandran Smaran,Batter,Indian,No,SRH,₹40 L
82,UAL1,Prashant Veer,All-rounder,Indian,No,CSK,₹40 L
83,UAL1,Rajangad Bawa,All-rounder,Indian,No,MI,₹40 L
84,UAL1,Anukul Roy,All-rounder,Indian,No,KKR,₹40 L
85,UAL1,Harsh Dubey,All-rounder,Indian,No,SRH,₹40 L
86,UAL1,Harpreet Brar,All-rounder,Indian,No,PBKS,₹40 L
87,UAL1,Samant Jakhar,All-rounder,Indian,No,CSK,₹30 L
88,UAL1,Shreyas Gopal,All-rounder,Indian,No,CSK,₹30 L
89,UAL1,Divyansh Joshi,All-rounder,Indian,No,MI,₹30 L
90,UAL1,Kartik Yadav,All-rounder,Indian,No,MI,₹30 L
91,UAL1,Manvanth Kumar,All-rounder,Indian,No,RCB,₹30 L
92,UAL1,Kanishk Chouhan,All-rounder,Indian,No,RCB,₹30 L
93,UAL1,Sairaj Patil,All-rounder,Indian,No,KKR,₹30 L
94,UWK1,Urvil Patel,Wicketkeeper,Indian,No,CSK,₹40 L
95,UWK1,Kartik Sharma,Wicketkeeper,Indian,No,CSK,₹40 L
96,UWK1,Abishek Porel,Wicketkeeper,Indian,No,SRH,₹40 L
97,UWK1,Kumar Kushagra,Wicketkeeper,Indian,No,GT,₹40 L
98,UWK1,Anuj Rawat,Wicketkeeper,Indian,No,GT,₹40 L
99,UWK1,SDNV Prasad,Wicketkeeper,Indian,No,MI,₹30 L
100,UWK1,Salil Arora,Wicketkeeper,Indian,No,SRH,₹30 L
101,UWK1,Vishnu Vinod,Wicketkeeper,Indian,No,PBKS,₹30 L
102,UWK1,Tejasvi Dahiya,Wicketkeeper,Indian,No,PBKS,₹30 L
103,UWK1,Siddharth Joon,Wicketkeeper,Indian,No,LSG,₹30 L
104,UFA1,Anshul Kamboj,Fast Bowler,Indian,No,CSK,₹40 L
105,UFA1,Ashwani Kumar,Fast Bowler,Indian,No,MI,₹40 L
106,UFA1,Rasikh Dar,Fast Bowler,Indian,No,RCB,₹40 L
107,UFA1,Sushant Mishra,Fast Bowler,Indian,No,RR,₹40 L
108,UFA1,Auqib Nabi,Fast Bowler,Indian,No,DC,₹40 L
109,UFA1,Vijaykumar Vyshak,Fast Bowler,Indian,No,PBKS,₹40 L
110,UFA1,Yash Thakur,Fast Bowler,Indian,No,PBKS,₹40 L
111,UFA1,Prince Yadav,Fast Bowler,Indian,No,LSG,₹40 L
112,USP1,Vipraj Nigam,Spinner,Indian,No,DC,₹40 L
113,USP1,Digvesh Singh Rathi,Spinner,Indian,No,LSG,₹40 L
114,USP1,Manav Suthar,Spinner,Indian,No,GT,₹40 L
115,USP1,Raghu Sharma,Spinner,Indian,No,MI,₹30 L
116,USP1,Jhathavedh Subramanyan,Spinner,Indian,No,MI,₹30 L
117,USP1,Vicky Ostwal,Spinner,Indian,No,RCB,₹30 L
118,USP1,Badal Rawat,Spinner,Indian,No,RCB,₹30 L
119,USP1,Prashant Solanki,Spinner,Indian,No,KKR,₹30 L
120,BA2,Devdutt Padikkal,Batter,Indian,Yes,RCB,₹1 Cr
121,BA2,Rovman Powell,Batter,OS,Yes,KKR,₹1 Cr
122,BA2,Dasun Shanaka,Batter,OS,Yes,RR,₹1 Cr
123,BA2,Shimron Hetmyer,Batter,OS,Yes,SRH,₹1 Cr
124,BA2,David Miller,Batter,OS,Yes,DC,₹1 Cr
125,BA2,Tristan Stubbs,Batter,OS,Yes,DC,₹1 Cr
126,BA2,Aiden Markram,Batter,OS,Yes,LSG,₹1 Cr
127,BA2,Glenn Phillips,Batter,OS,Yes,GT,₹1 Cr
128,BA2,Bevon Jacobs,Batter,OS,Yes,Unsold,₹1 Cr
129,BA2,Sarfaraz Khan,Batter,Indian,Yes,CSK,₹75 L
130,BA2,Jordan Cox,Batter,OS,Yes,RCB,₹75 L
131,AL2,Riyan Parag,All-rounder,Indian,Yes,RR,₹2 Cr
132,AL2,Nitish Kumar Reddy,All-rounder,Indian,Yes,SRH,₹2 Cr
133,AL2,Rachin Ravindra,All-rounder,OS,Yes,SRH,₹2 Cr
134,AL2,Axar Patel,All-rounder,Indian,Yes,DC,₹2 Cr
135,AL2,Marcus Stoinis,All-rounder,OS,Yes,PBKS,₹2 Cr
136,AL2,Sam Curran,All-rounder,OS,Yes,LSG,₹2 Cr
137,AL2,Washington Sundar,All-rounder,Indian,Yes,GT,₹2 Cr
138,AL2,Wanindu Hasaranga,All-rounder,OS,Yes,Unsold,₹2 Cr
139,AL2,Wiaan Mulder,All-rounder,OS,Yes,Unsold,₹2 Cr
140,AL2,Jamie Overton,All-rounder,OS,Yes,CSK,₹1 Cr
141,WK2,Tim Seifert,Wicketkeeper,OS,Yes,KKR,₹1 Cr
142,WK2,Dhruv Jurel,Wicketkeeper,Indian,Yes,RR,₹1 Cr
143,WK2,Donovan Ferreira,Wicketkeeper,OS,Yes,RR,₹1 Cr
144,WK2,Shai Hope,Wicketkeeper,OS,Yes,SRH,₹1 Cr
145,WK2,Prabhsimran Singh,Wicketkeeper,Indian,Yes,PBKS,₹1 Cr
146,WK2,Connor Esterhuizen,Wicketkeeper,OS,Yes,Unsold,₹75 L
147,WK2,Sam Harper,Wicketkeeper,OS,Yes,Unsold,₹75 L
148,WK2,Andries Gous,Wicketkeeper,OS,Yes,Unsold,₹75 L
149,FA2,Mohammed Siraj,Fast Bowler,Indian,Yes,GT,₹2 Cr
150,FA2,Kagiso Rabada,Fast Bowler,OS,Yes,GT,₹2 Cr
151,FA2,Prasidh Krishna,Fast Bowler,Indian,Yes,GT,₹2 Cr
152,FA2,Gerald Coetzee,Fast Bowler,OS,Yes,Unsold,₹2 Cr
153,FA2,Fazalhaq Farooqi,Fast Bowler,OS,Yes,Unsold,₹2 Cr
154,FA2,Adam Milne,Fast Bowler,OS,Yes,Unsold,₹2 Cr
155,FA2,Will O'Rourke,Fast Bowler,OS,Yes,Unsold,₹2 Cr
156,FA2,Tushar Deshpande,Fast Bowler,Indian,Yes,CSK,₹1 Cr
157,FA2,Jacob Duffy,Fast Bowler,OS,Yes,RCB,₹1 Cr
158,FA2,Nuwan Thushara,Fast Bowler,OS,Yes,RCB,₹1 Cr
159,UBA2,Ravi Singh,Batter,Indian,No,SRH,₹40 L
160,UBA2,Ashutosh Sharma,Batter,Indian,No,DC,₹40 L
161,UBA2,Sameer Rizvi,Batter,Indian,No,DC,₹40 L
162,UBA2,Paul Walter,Batter,OS,No,DC,₹40 L
163,UBA2,Priyansh Arya,Batter,Indian,No,PBKS,₹40 L
164,UBA2,Shashank Singh,Batter,Indian,No,PBKS,₹40 L
165,UBA2,Ayush Badoni,Batter,Indian,No,LSG,₹40 L
166,UBA2,Abdul Samad,Batter,Indian,No,LSG,₹40 L
167,UBA2,Uday Saharan,Batter,Indian,No,LSG,₹40 L
168,UBA2,Rahul Tewatia,Batter,Indian,No,GT,₹40 L
169,UAL2,Vikalp Tiwari,All-rounder,Indian,No,RR,₹30 L
170,UAL2,Sukhdeep Singh Bajwa,All-rounder,Indian,No,DC,₹30 L
171,UAL2,Aryaman Singh Dhaliwal,All-rounder,Indian,No,DC,₹30 L
172,UAL2,Nikhil Chaudhary,All-rounder,OS,No,PBKS,₹30 L
173,UAL2,Aman Khan,All-rounder,Indian,No,PBKS,₹30 L
174,UAL2,Rohan Rana,All-rounder,Indian,No,LSG,₹30 L
175,UAL2,Emanjot Singh Chahal,All-rounder,Indian,No,LSG,₹30 L
176,UAL2,Arjun Tendulkar,All-rounder,Indian,No,LSG,₹30 L
177,UAL2,Arshad Khan,All-rounder,Indian,No,GT,₹30 L
178,UAL2,Md Kounain Quraishi,All-rounder,Indian,No,GT,₹30 L
179,UAL2,Yash Rathod,All-rounder,Indian,No,GT,₹30 L
180,UAL2,Amshi de Silva,All-rounder,OS,No,Unsold,₹30 L
181,UFA2,Jakeem Pollard,Fast Bowler,OS,No,Unsold,₹40 L
182,UFA2,Navpreet Singh,Fast Bowler,Indian,No,MI,₹30 L
183,UFA2,Pratyush Kumar,Fast Bowler,Indian,No,RCB,₹30 L
184,UFA2,Abhinandan Singh,Fast Bowler,Indian,No,RCB,₹30 L
185,UFA2,Saurabh Dubey,Fast Bowler,Indian,No,KKR,₹30 L
186,UFA2,Onkar Tarmale,Fast Bowler,Indian,No,KKR,₹30 L
187,UFA2,JJ Basson,Fast Bowler,OS,No,RR,₹30 L
188,UFA2,Brijesh Sharma,Fast Bowler,Indian,No,RR,₹30 L
189,UFA2,Sakib Hussain,Fast Bowler,Indian,No,SRH,₹30 L
190,USP2,Manimaran Siddharth,Spinner,Indian,No,RR,₹30 L
191,USP2,Yash Punja,Spinner,Indian,No,RR,₹30 L
192,USP2,Bailapudi Yeswanth,Spinner,Indian,No,SRH,₹30 L
193,USP2,Krains Fuletra,Spinner,Indian,No,SRH,₹30 L
194,USP2,Zeeshan Ansari,Spinner,Indian,No,DC,₹30 L
195,USP2,Tripurana Vijay,Spinner,Indian,No,DC,₹30 L
196,USP2,Kartik Chadha,Spinner,Indian,No,PBKS,₹30 L
197,USP2,Khairullah Nikmal,Spinner,OS,No,Unsold,₹30 L
198,USP2,Joshua Brown,Spinner,OS,No,Unsold,₹30 L
199,BA3,Manish Pandey,Batter,Indian,Yes,KKR,₹75 L
200,BA3,Rahul Tripathi,Batter,Indian,Yes,KKR,₹75 L
201,BA3,Prithvi Shaw,Batter,Indian,Yes,DC,₹75 L
202,BA3,Cooper Connolly,Batter,OS,Yes,PBKS,₹75 L
203,BA3,Tom Banton,Batter,OS,Yes,GT,₹75 L
204,BA3,Pathum Nissanka,Batter,OS,Yes,Unsold,₹75 L
205,BA3,Sineth Jayawardena,Batter,OS,Yes,Unsold,₹75 L
206,BA3,Pavan Rathnayake,Batter,OS,Yes,Unsold,₹75 L
207,BA3,Tim Robinson,Batter,OS,Yes,Unsold,₹75 L
208,BA3,Tawhid Hridoy,Batter,OS,Yes,Unsold,₹75 L
209,BA3,Jordan Hermann,Batter,OS,Yes,Unsold,₹75 L
210,AL3,Shardul Thakur,All-rounder,Indian,Yes,MI,₹1 Cr
211,AL3,Corbin Bosch,All-rounder,OS,Yes,MI,₹1 Cr
212,AL3,Tom Curran,All-rounder,OS,Yes,RCB,₹1 Cr
213,AL3,Dan Lawrence,All-rounder,OS,Yes,KKR,₹1 Cr
214,AL3,Brydon Carse,All-rounder,OS,Yes,SRH,₹1 Cr
215,AL3,Azmatullah Omarzai,All-rounder,OS,Yes,PBKS,₹1 Cr
216,AL3,Jason Holder,All-rounder,OS,Yes,GT,₹1 Cr
217,AL3,Daniel Sams,All-rounder,OS,Yes,Unsold,₹1 Cr
218,AL3,Keemo Paul,All-rounder,OS,Yes,Unsold,₹1 Cr
219,AL3,Mohammad Nabi,All-rounder,OS,Yes,Unsold,₹1 Cr
220,FA3,Shamar Joseph,Fast Bowler,OS,Yes,KKR,₹1 Cr
221,FA3,Nandre Burger,Fast Bowler,OS,Yes,RR,₹1 Cr
222,FA3,Sandeep Sharma,Fast Bowler,Indian,Yes,RR,₹1 Cr
223,FA3,Nahid Rana,Fast Bowler,OS,Yes,RR,₹1 Cr
224,FA3,Thangarasu Natarajan,Fast Bowler,Indian,Yes,SRH,₹1 Cr
225,FA3,Khaleel Ahmed,Fast Bowler,Indian,Yes,SRH,₹1 Cr
226,FA3,Nathan Ellis,Fast Bowler,OS,Yes,SRH,₹1 Cr
227,FA3,Lungi Ngidi,Fast Bowler,OS,Yes,DC,₹1 Cr
228,FA3,Kyle Jamieson,Fast Bowler,OS,Yes,DC,₹1 Cr
229,FA3,Jaydev Unadkat,Fast Bowler,Indian,Yes,DC,₹1 Cr
230,FA3,Mukesh Kumar,Fast Bowler,Indian,Yes,DC,₹1 Cr
231,UBA3,Daksh Kamra,Batter,Indian,No,CSK,₹30 L
232,UBA3,Ramakrishna Ghosh,Batter,Indian,No,CSK,₹30 L
233,UBA3,Krish Bhagat,Batter,Indian,No,MI,₹30 L
234,UBA3,Rahul Kumar,Batter,Indian,No,MI,₹30 L
235,UBA3,Sarthak Ranjan,Batter,Indian,No,KKR,₹30 L
236,UBA3,Aman Rao,Batter,Indian,No,RR,₹30 L
237,UBA3,Pukhraj Mann,Batter,Indian,No,RR,₹30 L
238,UBA3,Kodimela Himateja,Batter,Indian,No,RR,₹30 L
239,UBA3,Shivang Kumar,Batter,Indian,No,SRH,₹30 L
240,UBA3,Ashwin Hebbar,Batter,Indian,No,DC,₹30 L
241,UFA3,Praful Hinge,Fast Bowler,Indian,No,SRH,₹30 L
242,UFA3,Abhilash Shetty,Fast Bowler,Indian,No,SRH,₹30 L
243,UFA3,Vivek Shelar,Fast Bowler,Indian,No,DC,₹30 L
244,UFA3,Gurnoor Brar,Fast Bowler,Indian,No,PBKS,₹30 L
245,UFA3,Akash Singh,Fast Bowler,Indian,No,LSG,₹30 L
246,UFA3,Raj Limbani,Fast Bowler,Indian,No,LSG,₹30 L
247,UFA3,Ashok Sharma,Fast Bowler,Indian,No,GT,₹30 L
248,UFA3,Tom Balkin,Fast Bowler,OS,No,Unsold,₹30 L
249,UFA3,Gideon Peters,Fast Bowler,OS,No,Unsold,₹30 L
250,AL4,Matthew Forde,All-rounder,OS,Yes,Unsold,₹1 Cr
251,AL4,George Linde,All-rounder,OS,Yes,Unsold,₹1 Cr
252,AL4,Dunith Wellalage,All-rounder,OS,Yes,Unsold,₹1 Cr
253,AL4,Zak Foulkes,All-rounder,OS,Yes,Unsold,₹1 Cr
254,AL4,Duan Jansen,All-rounder,OS,Yes,Unsold,₹1 Cr
255,AL4,Will Sutherland,All-rounder,OS,Yes,Unsold,₹1 Cr
256,AL4,Jack Edwards,All-rounder,OS,Yes,CSK,₹75 L
257,AL4,Nathan Smith,All-rounder,OS,Yes,CSK,₹75 L
258,AL4,James Coles,All-rounder,OS,Yes,RR,₹75 L
259,AL4,Shahbaz Ahmed,All-rounder,Indian,Yes,LSG,₹75 L
260,FA4,Akash Deep,Fast Bowler,Indian,Yes,PBKS,₹1 Cr
261,FA4,Xavier Bartlett,Fast Bowler,OS,Yes,PBKS,₹1 Cr
262,FA4,Ben Dwarshuis,Fast Bowler,OS,Yes,PBKS,₹1 Cr
263,FA4,Spencer Johnson,Fast Bowler,OS,Yes,LSG,₹1 Cr
264,FA4,Dushmantha Chameera,Fast Bowler,OS,Yes,LSG,₹1 Cr
265,FA4,Mohsin Khan,Fast Bowler,Indian,Yes,LSG,₹1 Cr
266,FA4,Harshal Patel,Fast Bowler,Indian,Yes,GT,₹1 Cr
267,FA4,Anrich Nortje,Fast Bowler,OS,Yes,GT,₹1 Cr
268,FA4,Jayden Seales,Fast Bowler,OS,Yes,Unsold,₹1 Cr
269,FA4,Billy Stanlake,Fast Bowler,OS,Yes,Unsold,₹1 Cr
270,UBA4,Sahil Parakh,Batter,Indian,No,DC,₹30 L
271,UBA4,Madhav Tiwari,Batter,Indian,No,DC,₹30 L
272,UBA4,Musheer Khan,Batter,Indian,No,PBKS,₹30 L
273,UBA4,Harnoor Singh,Batter,Indian,No,PBKS,₹30 L
274,UBA4,Akshat Raghuwanshi,Batter,Indian,No,LSG,₹30 L
275,UBA4,Mukul Choudhary,Batter,Indian,No,LSG,₹30 L
276,UBA4,Arshin Kulkarni,Batter,Indian,No,LSG,₹30 L
277,UBA4,Suryansh Shedge,Batter,Indian,No,GT,₹30 L
278,UBA4,Nishant Sindhu,Batter,Indian,No,GT,₹30 L
279,UBA4,Matthew de Villiers,Batter,OS,No,Unsold,₹30 L
280,AL5,Jayant Yadav,All-rounder,Indian,Yes,GT,₹75 L
281,AL5,Roston Chase,All-rounder,OS,Yes,Unsold,₹75 L
282,AL5,Chris Green,All-rounder,OS,Yes,Unsold,₹75 L
283,AL5,Eathan Bosch,All-rounder,OS,Yes,Unsold,₹75 L
284,AL5,Jason Smith,All-rounder,OS,Yes,Unsold,₹75 L
285,AL5,Nqobani Mokoena,All-rounder,OS,Yes,Unsold,₹75 L
286,AL5,Shamar Springer,All-rounder,OS,Yes,Unsold,₹75 L
287,AL5,Dian Forrester,All-rounder,OS,Yes,Unsold,₹75 L
288,AL5,Shamim Hossain,All-rounder,OS,Yes,Unsold,₹75 L
289,AL5,Jordan Thompson,All-rounder,OS,Yes,Unsold,₹75 L
290,FA5,Ottneil Baartman,Fast Bowler,OS,Yes,Unsold,₹1 Cr
291,FA5,Matthew Fisher,Fast Bowler,OS,Yes,Unsold,₹1 Cr
292,FA5,Blair Tickner,Fast Bowler,OS,Yes,Unsold,₹1 Cr
293,FA5,Riley Meredith,Fast Bowler,OS,Yes,Unsold,₹1 Cr
294,FA5,Gurjapneet Singh,Fast Bowler,Indian,Yes,CSK,₹75 L
295,FA5,Mukesh Choudhary,Fast Bowler,Indian,Yes,CSK,₹75 L
296,FA5,Yash Dayal,Fast Bowler,Indian,Yes,RCB,₹75 L
297,FA5,Vaibhav Arora,Fast Bowler,Indian,Yes,KKR,₹75 L
298,FA5,Kartik Tyagi,Fast Bowler,Indian,Yes,KKR,₹75 L
299,FA5,Yudhvir Singh Charak,Fast Bowler,Indian,Yes,KKR,₹75 L
300,FA6,Eshan Malinga,Fast Bowler,OS,Yes,SRH,₹75 L
301,FA6,Mahli Beardman,Fast Bowler,OS,Yes,DC,₹75 L
302,FA6,Richard Gleeson,Fast Bowler,OS,Yes,PBKS,₹75 L
303,FA6,Kwena Maphaka,Fast Bowler,OS,Yes,Unsold,₹75 L
304,FA6,Dilshan Madushanka,Fast Bowler,OS,Yes,Unsold,₹75 L
305,FA6,Blessing Muzarabani,Fast Bowler,OS,Yes,Unsold,₹75 L
306,FA6,Taskin Ahmed,Fast Bowler,OS,Yes,Unsold,₹75 L
307,FA6,Hasan Mahmud,Fast Bowler,OS,Yes,Unsold,₹75 L
308,FA6,Matthew Potts,Fast Bowler,OS,Yes,Unsold,₹75 L
309,FA6,Reece Topley,Fast Bowler,OS,Yes,Unsold,₹75 L
310,FA6,Lizaad Williams,Fast Bowler,OS,Yes,Unsold,₹75 L`;

const ACCELERATED_SETS = new Set(['AL4', 'FA4', 'UBA4', 'AL5', 'FA5', 'FA6']);

function parseBasePrice(str) {
  const s = str.trim();
  if (s.includes('Cr')) {
    return Math.round(parseFloat(s.replace(/[^\d.]/g, '')) * 100);
  }
  return Math.round(parseFloat(s.replace(/[^\d.]/g, '')));
}

function normalizeRole(role) {
  const r = role.trim();
  if (r.toLowerCase() === 'wicketkeeper') return 'Wicket-Keeper';
  if (r.toLowerCase() === 'all-rounder') return 'All-Rounder';
  return r;
}

async function fetchWikiInfo(name) {
  try {
    const slug = encodeURIComponent(name.replace(/\s+/g, '_'));
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`, {
      headers: { 'User-Agent': 'IPLAuctionArena/1.0 (https://github.com)' },
      signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) return {};
    const data = await res.json();
    const desc = (data.description || '').toLowerCase();
    if (!desc.includes('cricket')) return {};

    let nationality;
    if (desc.includes('indian')) nationality = 'India';
    else if (desc.includes('australian')) nationality = 'Australia';
    else if (desc.includes('english')) nationality = 'England';
    else if (desc.includes('south african')) nationality = 'South Africa';
    else if (desc.includes('new zealand')) nationality = 'New Zealand';
    else if (desc.includes('west indian') || desc.includes('barbadian') || desc.includes('jamaican') || desc.includes('trinidadian')) nationality = 'West Indies';
    else if (desc.includes('afghan')) nationality = 'Afghanistan';
    else if (desc.includes('sri lankan')) nationality = 'Sri Lanka';
    else if (desc.includes('bangladeshi')) nationality = 'Bangladesh';
    else if (desc.includes('zimbabwean')) nationality = 'Zimbabwe';
    else if (desc.includes('irish')) nationality = 'Ireland';
    else if (desc.includes('american')) nationality = 'USA';

    return {
      nationality,
      imageUrl: data.thumbnail?.source || null
    };
  } catch {
    return {};
  }
}

async function main() {
  const lines = RAW_CSV.trim().split('\n');
  const setsMap = new Map();

  for (const line of lines) {
    const [no, setName, name, roleRaw, indOs, _capped, _team, priceRaw] = line.split(',');
    if (!setsMap.has(setName)) {
      setsMap.set(setName, {
        name: setName,
        order: setsMap.size + 1,
        isAccelerated: ACCELERATED_SETS.has(setName),
        players: []
      });
    }
    const isOverseas = indOs.trim().toUpperCase() === 'OS';
    setsMap.get(setName).players.push({
      order: setsMap.get(setName).players.length + 1,
      name: name.trim(),
      role: normalizeRole(roleRaw),
      isOverseas,
      nationality: isOverseas ? 'Overseas' : 'India',
      basePrice: parseBasePrice(priceRaw),
      imageUrl: null
    });
  }

  const sets = Array.from(setsMap.values());
  const allPlayers = sets.flatMap((s) => s.players);
  console.log(`Parsed ${allPlayers.length} players across ${sets.length} sets. Checking Wikipedia photos in batches...`);

  let photosFound = 0;
  const BATCH_SIZE = 15;
  for (let i = 0; i < allPlayers.length; i += BATCH_SIZE) {
    const batch = allPlayers.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (p) => {
        const info = await fetchWikiInfo(p.name);
        if (info.imageUrl) {
          p.imageUrl = info.imageUrl;
          photosFound++;
        }
        if (p.isOverseas && info.nationality) {
          p.nationality = info.nationality;
        }
      })
    );
    process.stdout.write(`\rProcessed ${Math.min(i + BATCH_SIZE, allPlayers.length)}/${allPlayers.length} (Photos found: ${photosFound})`);
  }
  console.log('');

  await fs.writeFile(SEED_OUT, JSON.stringify({ sets }, null, 2), 'utf-8');
  console.log(`Saved ${SEED_OUT} with ${photosFound} Wikipedia photos (${allPlayers.length - photosFound} will use default avatar).`);
}

main();
