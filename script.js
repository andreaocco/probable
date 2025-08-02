// Configuración de Firebase
const firebaseConfig = {
    apiKey: "AIzaSyAoO7d5L5EHaWZvp8YUNz4jbquuftMdLGo",
    authDomain: "qempq-ba73f.firebaseapp.com",
    databaseURL: "https://qempq-ba73f-default-rtdb.firebaseio.com",
    projectId: "qempq-ba73f",
    storageBucket: "qempq-ba73f.firebasestorage.app",
    messagingSenderId: "770641182886",
    appId: "1:770641182886:web:a3260f95182187bf677467",
    measurementId: "G-YX8STYPMJP"
};

// Inicializar Firebase
firebase.initializeApp(firebaseConfig);
const database = firebase.database();

// Datos del juego
const gameData = {
    questions: [
        "¿Quién es más probable que llegue tarde?",
        "¿Quién es más probable que mande un mensaje al grupo equivocado?",
        "¿Quién es más probable que organice una fiesta sorpresa?",
        "¿Quién es más probable que se ría en medio de una situación seria?",
        "¿Quién es más probable que se le olvide cerrar el micrófono en una reunión virtual?",
        "¿Quién es más probable que tenga comida escondida en la maleta?",
        "¿Quién es más probable que tome en una integración laboral?",
        "¿Quién es más probable que sea el primero en probar algo nuevo?",
        "¿Quién es más probable que organice una salida después del trabajo?",
        "¿Quién es más probable que tenga la mejor colección de memes o stickers?",
        "¿Quién es más probable que sea el más competitivo en juegos?",
        "¿Quién es más probable que recuerde todos los cumpleaños?",
        "¿Quién es más probable que cante en voz alta sin darse cuenta?",
        "¿Quién es más probable que haga amigos en cualquier parte?",
        "¿Quién es más probable que se desmaye?"
    ],
    players: [],
    currentRound: 1,
    currentQuestion: 1,
    votes: {},
    scores: {},
    timer: null,
    timeLeft: 30,
    isAdmin: false,
    currentPlayer: null,
    gameId: null,
    playerId: null
};

// Elementos del DOM
let elements = {};

// Función para inicializar elementos
function initializeElements() {
    elements = {
        playerName: document.getElementById('playerName'),
        joinBtn: document.getElementById('joinBtn'),
        playersConnected: document.getElementById('playersConnected'),
        adminControls: document.getElementById('adminControls'),
        startBtn: document.getElementById('startBtn'),
        roundDisplay: document.getElementById('roundDisplay'),
        questionDisplay: document.getElementById('questionDisplay'),
        currentQuestion: document.getElementById('currentQuestion'),
        playersGrid: document.getElementById('playersGrid'),
        submitVote: document.getElementById('submitVote'),
        resultsArea: document.getElementById('resultsArea'),
        liveResults: document.getElementById('liveResults'),
        nextQuestion: document.getElementById('nextQuestion'),
        timer: document.getElementById('timer'),
        winnerName: document.getElementById('winnerName'),
        winnerScore: document.getElementById('winnerScore'),
        finalStandings: document.getElementById('finalStandings'),
        playAgain: document.getElementById('playAgain'),
        welcome: document.getElementById('welcomeScreen'),
        game: document.getElementById('gameScreen'),
        results: document.getElementById('resultsScreen'),
        closeGameBtn: document.getElementById('closeGameBtn'),
        adminGameControls: document.getElementById('adminGameControls'),
        gameClosedScreen: document.getElementById('gameClosedScreen'),
        returnToLobby: document.getElementById('returnToLobby')
    };
}

// Función para generar ID único
function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// Unirse al juego
function joinGame() {
    const name = elements.playerName.value.trim();
    if (name) {
        // Generar ID único para este jugador
        gameData.playerId = generateId();
        gameData.currentPlayer = name;
        
        // Crear o unirse a un juego
        createOrJoinGame(name);
    }
}

// Crear o unirse a un juego
function createOrJoinGame(playerName) {
    // Buscar juegos activos
    database.ref('games').orderByChild('status').equalTo('waiting')
        .limitToFirst(1)
        .once('value')
        .then(snapshot => {
            if (snapshot.exists()) {
                // Unirse a un juego existente
                const gameId = Object.keys(snapshot.val())[0];
                joinExistingGame(gameId, playerName);
            } else {
                // Crear un nuevo juego
                createNewGame(playerName);
            }
        })
        .catch(error => {
            console.log("Creando nuevo juego por error:", error);
            createNewGame(playerName);
        });
}

// Crear nuevo juego
function createNewGame(playerName) {
    gameData.gameId = generateId();
    gameData.isAdmin = true;
    
    const gameRef = database.ref(`games/${gameData.gameId}`);
    
    // Crear el juego
    gameRef.set({
        id: gameData.gameId,
        status: 'waiting',
        createdAt: firebase.database.ServerValue.TIMESTAMP,
        currentRound: 1,
        currentQuestion: 1,
        hostId: gameData.playerId,
        hostDisconnected: false
    }).then(() => {
        // Agregar jugador al juego
        addPlayerToGame(playerName);
        setupGameListeners();
        checkAndAssignBackupAdmin(); // Configurar respaldo
        alert(`¡Hola ${playerName}! Eres el administrador. Cuando todos se hayan unido, haz clic en "Iniciar Juego"`);
    });
}

// Unirse a juego existente
function joinExistingGame(gameId, playerName) {
    gameData.gameId = gameId;
    gameData.isAdmin = false;
    
    // Verificar si el juego aún está esperando
    database.ref(`games/${gameId}`).once('value').then(snapshot => {
        const game = snapshot.val();
        if (game && game.status === 'waiting') {
            addPlayerToGame(playerName);
            setupGameListeners();
            alert(`¡Hola ${playerName}! Espera a que el administrador inicie el juego`);
        } else {
            // Si el juego ya empezó o no existe, crear uno nuevo
            createNewGame(playerName);
        }
    });
}

// Agregar jugador al juego
function addPlayerToGame(playerName) {
    const playerRef = database.ref(`games/${gameData.gameId}/players/${gameData.playerId}`);
    playerRef.set({
        id: gameData.playerId,
        name: playerName,
        joinedAt: firebase.database.ServerValue.TIMESTAMP
    }).then(() => {
        // Configurar desconexión para este jugador
        playerRef.onDisconnect().remove();
        
        // Si es administrador, configurar sistema de respaldo
        if (gameData.isAdmin) {
            checkAndAssignBackupAdmin();
        }
    });
}

// Función para verificar y asignar administrador de respaldo
function checkAndAssignBackupAdmin() {
    // Si el administrador actual se desconecta, asignar uno nuevo
    if (gameData.gameId && gameData.playerId) {
        const gameRef = database.ref(`games/${gameData.gameId}`);
        
        gameRef.onDisconnect().update({
            hostDisconnected: true,
            hostDisconnectedAt: firebase.database.ServerValue.TIMESTAMP
        });
        
        // Listener para cambios en el host
        database.ref(`games/${gameData.gameId}`).on('value', snapshot => {
            if (snapshot.exists()) {
                const game = snapshot.val();
                if (game.hostDisconnected && game.players) {
                    // Asignar nuevo administrador (el primer jugador conectado)
                    const players = Object.values(game.players);
                    if (players.length > 0) {
                        const newHost = players[0];
                        if (newHost.id === gameData.playerId && !gameData.isAdmin) {
                            // Este jugador se convierte en el nuevo administrador
                            gameData.isAdmin = true;
                            if (elements.adminControls) {
                                elements.adminControls.style.display = 'block';
                            }
                            if (elements.adminGameControls) {
                                elements.adminGameControls.style.display = 'block';
                            }
                            
                            // Actualizar el host en la base de datos
                            database.ref(`games/${gameData.gameId}`).update({
                                hostId: newHost.id,
                                hostDisconnected: null
                            });
                            
                            alert('¡Te has convertido en el nuevo administrador del juego!');
                        }
                    }
                }
            }
        });
    }
}

// Configurar listeners en tiempo real
function setupGameListeners() {
    // Listener para jugadores conectados
    database.ref(`games/${gameData.gameId}/players`).on('value', snapshot => {
        if (snapshot.exists()) {
            gameData.players = Object.values(snapshot.val());
            updatePlayersList();
            
            // Mostrar controles de admin si es necesario
            if (gameData.isAdmin) {
                elements.adminControls.style.display = 'block';
                if (elements.adminGameControls) {
                    elements.adminGameControls.style.display = 'block';
                }
            }
        }
    });
    
    // Listener para estado del juego
    database.ref(`games/${gameData.gameId}`).on('value', snapshot => {
        if (snapshot.exists()) {
            const game = snapshot.val();
            
            // Si el juego empieza
            if (game.status === 'playing' && elements.welcome.classList.contains('active')) {
                elements.welcome.classList.remove('active');
                elements.game.classList.add('active');
                gameData.currentRound = game.currentRound;
                gameData.currentQuestion = game.currentQuestion;
                startRound();
            }
            
            // Si hay cambios en ronda/pregunta
            if (game.status === 'playing') {
                if (game.currentRound !== gameData.currentRound || game.currentQuestion !== gameData.currentQuestion) {
                    gameData.currentRound = game.currentRound;
                    gameData.currentQuestion = game.currentQuestion;
                    updateRoundDisplay();
                    if (elements.game.classList.contains('active')) {
                        showQuestion();
                    }
                }
            }
            
            // Si el juego termina
            if (game.status === 'finished' && elements.game.classList.contains('active')) {
                showFinalResults();
            }
            
            // Si el juego es cerrado
            if (game.status === 'closed') {
                showGameClosedScreen();
            }
        }
    });
    
    // Listener para votos en tiempo real
    database.ref(`games/${gameData.gameId}/votes`).on('value', snapshot => {
        if (snapshot.exists()) {
            gameData.votes = snapshot.val();
            // Actualizar resultados si estamos en la pantalla de resultados
            if (elements.resultsArea && elements.resultsArea.style.display !== 'none') {
                updateLiveResults();
            }
        }
    });
}

// Actualizar lista de jugadores
function updatePlayersList() {
    if (!elements.playersConnected) return;
    
    elements.playersConnected.innerHTML = '';
    gameData.players.forEach(player => {
        const li = document.createElement('li');
        li.textContent = player.name;
        if (player.name === gameData.currentPlayer) {
            li.innerHTML += ' ← (Tú)';
        }
        if (gameData.isAdmin && player.id === gameData.playerId) {
            li.innerHTML += ' (Admin)';
        }
        elements.playersConnected.appendChild(li);
    });
}

// Iniciar el juego (solo admin)
function startGame() {
    if (gameData.players.length < 3) {
        alert('Se necesitan al menos 3 jugadores para comenzar el juego.');
        return;
    }
    
    // Inicializar scores
    const initialScores = {};
    gameData.players.forEach(player => {
        initialScores[player.id] = { name: player.name, score: 0 };
    });
    
    // Actualizar estado del juego
    database.ref(`games/${gameData.gameId}`).update({
        status: 'playing',
        currentRound: 1,
        currentQuestion: 1,
        scores: initialScores
    });
}

// Cerrar el juego (solo admin)
function closeGame() {
    if (gameData.isAdmin && gameData.gameId) {
        // Confirmar antes de cerrar
        if (confirm('¿Estás seguro de que quieres cerrar el juego para todos los jugadores?')) {
            // Actualizar estado del juego a cerrado
            database.ref(`games/${gameData.gameId}`).update({
                status: 'closed',
                closedBy: gameData.currentPlayer,
                closedAt: firebase.database.ServerValue.TIMESTAMP
            });
        }
    }
}

// Mostrar pantalla de juego cerrado
function showGameClosedScreen() {
    // Ocultar otras pantallas
    if (elements.game) elements.game.classList.remove('active');
    if (elements.welcome) elements.welcome.classList.remove('active');
    if (elements.results) elements.results.classList.remove('active');
    
    // Mostrar pantalla de juego cerrado
    if (elements.gameClosedScreen) elements.gameClosedScreen.classList.add('active');
}

// Volver al inicio desde juego cerrado
function returnToLobby() {
    // Limpiar datos del juego
    gameData.players = [];
    gameData.currentRound = 1;
    gameData.currentQuestion = 1;
    gameData.votes = {};
    gameData.scores = {};
    gameData.isAdmin = false;
    gameData.gameId = null;
    
    // Volver a pantalla de bienvenida
    if (elements.gameClosedScreen) elements.gameClosedScreen.classList.remove('active');
    if (elements.welcome) elements.welcome.classList.add('active');
    
    // Limpiar selección de admin
    if (elements.adminControls) elements.adminControls.style.display = 'none';
    if (elements.adminGameControls) elements.adminGameControls.style.display = 'none';
    if (elements.playerName) elements.playerName.value = '';
    
    // Actualizar lista de jugadores
    updatePlayersList();
}

// Iniciar ronda
function startRound() {
    updateRoundDisplay();
    showQuestion();
}

// Actualizar display de ronda
function updateRoundDisplay() {
    if (elements.roundDisplay) {
        elements.roundDisplay.textContent = `Ronda ${gameData.currentRound}/3`;
    }
    if (elements.questionDisplay) {
        elements.questionDisplay.textContent = `Pregunta ${gameData.currentQuestion}/5`;
    }
}

// Mostrar pregunta
function showQuestion() {
    const questionIndex = (gameData.currentRound - 1) * 5 + (gameData.currentQuestion - 1);
    if (elements.currentQuestion) {
        elements.currentQuestion.textContent = gameData.questions[questionIndex];
    }
    
    // Mostrar jugadores para votar
    showPlayerOptions();
    
    // Iniciar temporizador
    startTimer();
    
    // Mostrar área de votación
    if (document.querySelector('.voting-area')) {
        document.querySelector('.voting-area').style.display = 'block';
    }
    if (elements.resultsArea) {
        elements.resultsArea.style.display = 'none';
    }
    if (elements.nextQuestion) {
        elements.nextQuestion.style.display = 'none';
    }
}

// Mostrar opciones de jugadores
function showPlayerOptions() {
    if (!elements.playersGrid) return;
    
    elements.playersGrid.innerHTML = '';
    elements.submitVote.disabled = true;
    
    gameData.players.forEach(player => {
        if (player.name !== gameData.currentPlayer) {
            const div = document.createElement('div');
            div.className = 'player-option';
            div.textContent = player.name;
            div.dataset.playerId = player.id;
            div.dataset.playerName = player.name;
            div.addEventListener('click', () => selectPlayer(div));
            elements.playersGrid.appendChild(div);
        }
    });
}

// Seleccionar jugador
function selectPlayer(element) {
    // Remover selección anterior
    document.querySelectorAll('.player-option').forEach(opt => {
        opt.classList.remove('selected');
    });
    
    // Marcar como seleccionado
    element.classList.add('selected');
    if (elements.submitVote) {
        elements.submitVote.disabled = false;
    }
}

// Iniciar temporizador
function startTimer() {
    gameData.timeLeft = 30;
    if (elements.timer) {
        elements.timer.textContent = gameData.timeLeft;
    }
    
    if (gameData.timer) {
        clearInterval(gameData.timer);
    }
    
    gameData.timer = setInterval(() => {
        gameData.timeLeft--;
        if (elements.timer) {
            elements.timer.textContent = gameData.timeLeft;
        }
        
        if (gameData.timeLeft <= 0) {
            clearInterval(gameData.timer);
            // Si se acaba el tiempo, mostrar resultados
            if (document.querySelector('.player-option.selected')) {
                submitVote();
            } else {
                showResults();
            }
        }
    }, 1000);
}

// Enviar voto
function submitVote() {
    const selected = document.querySelector('.player-option.selected');
    if (selected) {
        const votedPlayerId = selected.dataset.playerId;
        const votedPlayerName = selected.dataset.playerName;
        const questionIndex = (gameData.currentRound - 1) * 5 + (gameData.currentQuestion - 1);
        const voteKey = `${questionIndex}_${gameData.playerId}`;
        
        // Guardar voto en Firebase
        const voteRef = database.ref(`games/${gameData.gameId}/votes/${voteKey}`);
        voteRef.set({
            voterId: gameData.playerId,
            voterName: gameData.currentPlayer,
            votedId: votedPlayerId,
            votedName: votedPlayerName,
            questionIndex: questionIndex,
            timestamp: firebase.database.ServerValue.TIMESTAMP
        }).then(() => {
            // Detener temporizador
            clearInterval(gameData.timer);
            showResults();
        });
    }
}

// Mostrar resultados
function showResults() {
    // Ocultar área de votación
    if (document.querySelector('.voting-area')) {
        document.querySelector('.voting-area').style.display = 'none';
    }
    if (elements.resultsArea) {
        elements.resultsArea.style.display = 'block';
    }
    
    // Calcular y mostrar resultados
    updateLiveResults();
    
    // Si no es la última pregunta, mostrar botón siguiente (solo admin)
    if (gameData.isAdmin) {
        if (elements.nextQuestion) {
            if (!(gameData.currentQuestion === 5 && gameData.currentRound === 3)) {
                elements.nextQuestion.style.display = 'inline-block';
                elements.nextQuestion.textContent = 'Siguiente Pregunta';
            } else {
                elements.nextQuestion.textContent = 'Ver Resultados Finales';
                elements.nextQuestion.style.display = 'inline-block';
            }
        }
    }
}

// Actualizar resultados en vivo
function updateLiveResults() {
    const questionIndex = (gameData.currentRound - 1) * 5 + (gameData.currentQuestion - 1);
    
    // Filtrar votos para esta pregunta
    const votesForThisQuestion = Object.values(gameData.votes || {}).filter(vote => 
        vote.questionIndex === questionIndex
    );
    
    // Mostrar resultados en vivo
    if (elements.liveResults) {
        elements.liveResults.innerHTML = '<h4>Votos recibidos:</h4>';
        
        // Mostrar quién votó por quién
        votesForThisQuestion.forEach(vote => {
            const div = document.createElement('div');
            div.className = 'vote-item';
            div.innerHTML = `<span class="voter-name">${vote.voterName}</span> → <span class="player-name">${vote.votedName}</span>`;
            elements.liveResults.appendChild(div);
        });
    }
}

// Siguiente pregunta (solo admin)
function nextQuestion() {
    // Si es la última pregunta de la última ronda
    if (gameData.currentQuestion === 5 && gameData.currentRound === 3) {
        endGame();
        return;
    }
    
    let nextRound = gameData.currentRound;
    let nextQuestion = gameData.currentQuestion + 1;
    
    if (nextQuestion > 5) {
        nextRound++;
        nextQuestion = 1;
    }
    
    // Actualizar juego en Firebase
    database.ref(`games/${gameData.gameId}`).update({
        currentRound: nextRound,
        currentQuestion: nextQuestion
    });
}

// Terminar juego
function endGame() {
    database.ref(`games/${gameData.gameId}`).update({
        status: 'finished'
    });
}

// Mostrar resultados finales
function showFinalResults() {
    if (elements.game) elements.game.classList.remove('active');
    if (elements.results) elements.results.classList.add('active');
    
    // Calcular puntajes finales
    const finalScores = {};
    Object.values(gameData.votes || {}).forEach(vote => {
        if (!finalScores[vote.votedName]) {
            finalScores[vote.votedName] = 0;
        }
        finalScores[vote.votedName]++;
    });
    
    // Encontrar ganador
    let winner = '';
    let maxScore = -1;
    
    for (let player in finalScores) {
        if (finalScores[player] > maxScore) {
            maxScore = finalScores[player];
            winner = player;
        }
    }
    
    if (elements.winnerName) elements.winnerName.textContent = winner;
    if (elements.winnerScore) elements.winnerScore.textContent = `Con ${maxScore} puntos`;
    
    // Mostrar clasificación final
    const sortedPlayers = Object.keys(finalScores)
        .map(player => ({ name: player, score: finalScores[player] }))
        .sort((a, b) => b.score - a.score);
    
    if (elements.finalStandings) {
        elements.finalStandings.innerHTML = '';
        sortedPlayers.forEach((player, index) => {
            const li = document.createElement('li');
            li.innerHTML = `
                <span class="standing-name">${index + 1}. ${player.name}</span>
                <span class="standing-score">${player.score} pts</span>
            `;
            elements.finalStandings.appendChild(li);
        });
    }
}

// Jugar de nuevo
function playAgain() {
    // Solo el admin puede reiniciar
    if (gameData.isAdmin && gameData.gameId) {
        // Eliminar juego anterior
        database.ref(`games/${gameData.gameId}`).remove().then(() => {
            // Reiniciar datos
            gameData.players = [];
            gameData.currentRound = 1;
            gameData.currentQuestion = 1;
            gameData.votes = {};
            gameData.scores = {};
            gameData.isAdmin = false;
            gameData.gameId = null;
            
            // Volver a pantalla de inicio
            if (elements.results) elements.results.classList.remove('active');
            if (elements.welcome) elements.welcome.classList.add('active');
            if (elements.adminControls) elements.adminControls.style.display = 'none';
            if (elements.adminGameControls) elements.adminGameControls.style.display = 'none';
            if (elements.playerName) elements.playerName.value = '';
        });
    }
}

// Inicializar cuando el DOM esté listo
document.addEventListener('DOMContentLoaded', function() {
    // Inicializar elementos
    initializeElements();
    
    // Event Listeners
    if (elements.joinBtn) elements.joinBtn.addEventListener('click', joinGame);
    if (elements.startBtn) elements.startBtn.addEventListener('click', startGame);
    if (elements.submitVote) elements.submitVote.addEventListener('click', submitVote);
    if (elements.nextQuestion) elements.nextQuestion.addEventListener('click', nextQuestion);
    if (elements.playAgain) elements.playAgain.addEventListener('click', playAgain);
    if (elements.closeGameBtn) elements.closeGameBtn.addEventListener('click', closeGame);
    if (elements.returnToLobby) elements.returnToLobby.addEventListener('click', returnToLobby);
    
    // Permitir unirse con Enter
    if (elements.playerName) {
        elements.playerName.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                joinGame();
            }
        });
    }
    
    // Inicializar
    updatePlayersList();
});