package model

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"gorm.io/gorm"
)

// QuotaData 柱状图数据
type QuotaData struct {
	Id                  int    `json:"id"`
	UserID              int    `json:"user_id" gorm:"index"`
	Username            string `json:"username" gorm:"index:idx_qdt_model_user_name,priority:2;size:64;default:''"`
	ModelName           string `json:"model_name" gorm:"index:idx_qdt_model_user_name,priority:1;size:64;default:''"`
	CreatedAt           int64  `json:"created_at" gorm:"bigint;index:idx_qdt_created_at,priority:2"`
	UseGroup            string `json:"use_group" gorm:"index;size:64;default:''"`
	TokenID             int    `json:"token_id" gorm:"index;default:0"`
	ChannelID           int    `json:"channel_id" gorm:"index;default:0"`
	NodeName            string `json:"node_name" gorm:"index;size:64;default:''"`
	TokenUsed           int    `json:"token_used" gorm:"default:0"`
	Count               int    `json:"count" gorm:"default:0"`
	Quota               int    `json:"quota" gorm:"default:0"`
	CacheReadTokens     int64  `json:"cache_read_tokens" gorm:"default:0"`
	CacheCreationTokens int64  `json:"cache_creation_tokens" gorm:"default:0"`
}

type QuotaDataLogParams struct {
	UserID              int
	Username            string
	ModelName           string
	Quota               int
	CreatedAt           int64
	TokenUsed           int
	CacheReadTokens     int64
	CacheCreationTokens int64
	UseGroup            string
	TokenID             int
	ChannelID           int
	NodeName            string
}

type UserRegistrationTrendData struct {
	CreatedAt int64 `json:"created_at"`
	Count     int64 `json:"count"`
}

type UserPaymentTrendData struct {
	CreatedAt       int64   `json:"created_at"`
	CompleteTime    int64   `json:"complete_time"`
	Count           int64   `json:"count"`
	Amount          float64 `json:"amount"`
	Money           float64 `json:"money"`
	Status          string  `json:"status"`
	PaymentMethod   string  `json:"payment_method"`
	PaymentProvider string  `json:"payment_provider"`
}

// StartQuotaDataUpdater uses one writer for periodic and final saves. Its
// shutdown budget includes a write that was already running at SIGTERM.
func StartQuotaDataUpdater() func(context.Context) error {
	ctx, cancel := context.WithCancel(context.Background())
	stop := make(chan struct{})
	done := make(chan struct{})
	go func() {
		defer close(done)
		for {
			saveQuotaDataCache(ctx)
			select {
			case <-stop:
				saveQuotaDataCache(ctx)
				return
			case <-time.After(time.Duration(max(1, common.DataExportInterval)) * time.Minute):
			}
		}
	}()
	return func(deadline context.Context) error {
		defer cancel()
		close(stop)
		return common.WaitForShutdown(deadline, done)
	}
}

var CacheQuotaData = make(map[string]*QuotaData)
var CacheQuotaDataLock = sync.Mutex{}

func logQuotaDataCache(quotaData *QuotaData) {
	key := fmt.Sprintf("%d\x00%s\x00%s\x00%d\x00%s\x00%d\x00%d\x00%s",
		quotaData.UserID,
		quotaData.Username,
		quotaData.ModelName,
		quotaData.CreatedAt,
		quotaData.UseGroup,
		quotaData.TokenID,
		quotaData.ChannelID,
		quotaData.NodeName,
	)
	count := quotaData.Count
	quota := quotaData.Quota
	tokenUsed := quotaData.TokenUsed
	cachedQuotaData, ok := CacheQuotaData[key]
	if ok {
		cachedQuotaData.Count += count
		cachedQuotaData.Quota += quota
		cachedQuotaData.TokenUsed += tokenUsed
		cachedQuotaData.CacheReadTokens += quotaData.CacheReadTokens
		cachedQuotaData.CacheCreationTokens += quotaData.CacheCreationTokens
		quotaData = cachedQuotaData
	}
	CacheQuotaData[key] = quotaData
}

func LogQuotaData(params QuotaDataLogParams) {
	// 只精确到小时
	createdAt := params.CreatedAt - (params.CreatedAt % 3600)
	quotaData := &QuotaData{
		UserID:              params.UserID,
		Username:            params.Username,
		ModelName:           params.ModelName,
		CreatedAt:           createdAt,
		UseGroup:            params.UseGroup,
		TokenID:             params.TokenID,
		ChannelID:           params.ChannelID,
		NodeName:            params.NodeName,
		Count:               1,
		Quota:               params.Quota,
		TokenUsed:           params.TokenUsed,
		CacheReadTokens:     max(0, params.CacheReadTokens),
		CacheCreationTokens: max(0, params.CacheCreationTokens),
	}

	CacheQuotaDataLock.Lock()
	defer CacheQuotaDataLock.Unlock()
	logQuotaDataCache(quotaData)
}

func saveQuotaDataCache(ctx context.Context) {
	if ctx.Err() != nil || !common.DataExportEnabled {
		return
	}
	// A blocked save must not hold up request completion during HTTP drain.
	CacheQuotaDataLock.Lock()
	pending := CacheQuotaData
	CacheQuotaData = make(map[string]*QuotaData)
	CacheQuotaDataLock.Unlock()

	saved := 0
	for _, quotaData := range pending {
		if ctx.Err() != nil {
			return
		}
		db := DB.WithContext(ctx)
		// Each entry increments count, so an unchanged row cannot be a match.
		result := db.Table("quota_data").
			Where("user_id = ? and username = ? and model_name = ? and created_at = ? and use_group = ? and token_id = ? and channel_id = ? and node_name = ?",
				quotaData.UserID, quotaData.Username, quotaData.ModelName, quotaData.CreatedAt, quotaData.UseGroup, quotaData.TokenID, quotaData.ChannelID, quotaData.NodeName).
			Updates(map[string]any{
				"count":                 gorm.Expr("count + ?", quotaData.Count),
				"quota":                 gorm.Expr("quota + ?", quotaData.Quota),
				"token_used":            gorm.Expr("token_used + ?", quotaData.TokenUsed),
				"cache_read_tokens":     gorm.Expr("cache_read_tokens + ?", quotaData.CacheReadTokens),
				"cache_creation_tokens": gorm.Expr("cache_creation_tokens + ?", quotaData.CacheCreationTokens),
			})
		if result.Error == nil && result.RowsAffected == 0 {
			result = db.Table("quota_data").Create(quotaData)
		}
		if result.Error != nil {
			common.SysError(common.LogText("failed to save dashboard data: %v", result.Error))
			continue
		}
		saved++
	}
	if saved > 0 {
		common.SysLog(common.LogText("saved dashboard data, %d records", saved))
	}
}

func GetQuotaDataByUsername(username string, startTime int64, endTime int64) (quotaData []*QuotaData, err error) {
	var quotaDatas []*QuotaData
	// 从quota_data表中查询数据
	err = DB.Table("quota_data").
		Select("user_id, username, model_name, created_at, sum(count) as count, sum(quota) as quota, sum(token_used) as token_used, sum(cache_read_tokens) as cache_read_tokens, sum(cache_creation_tokens) as cache_creation_tokens").
		Where("username = ? and created_at >= ? and created_at <= ?", username, startTime, endTime).
		Group("user_id, username, model_name, created_at").
		Find(&quotaDatas).Error
	return quotaDatas, err
}

func GetQuotaDataByUserId(userId int, startTime int64, endTime int64) (quotaData []*QuotaData, err error) {
	var quotaDatas []*QuotaData
	// 从quota_data表中查询数据
	err = DB.Table("quota_data").
		Select("user_id, username, model_name, created_at, sum(count) as count, sum(quota) as quota, sum(token_used) as token_used, sum(cache_read_tokens) as cache_read_tokens, sum(cache_creation_tokens) as cache_creation_tokens").
		Where("user_id = ? and created_at >= ? and created_at <= ?", userId, startTime, endTime).
		Group("user_id, username, model_name, created_at").
		Find(&quotaDatas).Error
	return quotaDatas, err
}

func GetQuotaDataGroupByUser(startTime int64, endTime int64) (quotaData []*QuotaData, err error) {
	var quotaDatas []*QuotaData
	err = DB.Table("quota_data").
		Select("username, created_at, sum(count) as count, sum(quota) as quota, sum(token_used) as token_used, sum(cache_read_tokens) as cache_read_tokens, sum(cache_creation_tokens) as cache_creation_tokens").
		Where("created_at >= ? and created_at <= ?", startTime, endTime).
		Group("username, created_at").
		Find(&quotaDatas).Error
	return quotaDatas, err
}

func GetAllQuotaDates(startTime int64, endTime int64, username string) (quotaData []*QuotaData, err error) {
	if username != "" {
		return GetQuotaDataByUsername(username, startTime, endTime)
	}
	var quotaDatas []*QuotaData
	// 从quota_data表中查询数据
	// only select model_name, sum(count) as count, sum(quota) as quota, model_name, created_at from quota_data group by model_name, created_at;
	//err = DB.Table("quota_data").Where("created_at >= ? and created_at <= ?", startTime, endTime).Find(&quotaDatas).Error
	err = DB.Table("quota_data").Select("model_name, sum(count) as count, sum(quota) as quota, sum(token_used) as token_used, sum(cache_read_tokens) as cache_read_tokens, sum(cache_creation_tokens) as cache_creation_tokens, created_at").Where("created_at >= ? and created_at <= ?", startTime, endTime).Group("model_name, created_at").Find(&quotaDatas).Error
	return quotaDatas, err
}

func GetUserRegistrationTrendData(
	startTime int64,
	endTime int64,
) (trendData []*UserRegistrationTrendData, err error) {
	var users []User
	query := DB.Model(&User{}).Select("created_at")
	if startTime > 0 {
		query = query.Where("created_at >= ?", startTime)
	}
	if endTime > 0 {
		query = query.Where("created_at <= ?", endTime)
	}
	if err = query.Find(&users).Error; err != nil {
		return nil, err
	}

	trendData = make([]*UserRegistrationTrendData, 0, len(users))
	for _, user := range users {
		trendData = append(trendData, &UserRegistrationTrendData{
			CreatedAt: user.CreatedAt,
			Count:     1,
		})
	}
	return trendData, nil
}

func GetUserPaymentTrendData(
	startTime int64,
	endTime int64,
	status string,
	paymentMethod string,
) (trendData []*UserPaymentTrendData, err error) {
	var topUps []TopUpLog
	timeColumn := "create_time"
	if status == common.TopUpStatusSuccess {
		timeColumn = "complete_time"
	}

	query := DB.Model(&TopUp{}).
		Select("create_time, complete_time, " + topUpDisplayValues + ", status, payment_method, payment_provider")
	if startTime > 0 {
		query = query.Where(timeColumn+" >= ?", startTime)
	}
	if endTime > 0 {
		query = query.Where(timeColumn+" <= ?", endTime)
	}
	if status != "" {
		query = query.Where("status = ?", status)
	}
	if paymentMethod != "" {
		query = query.Where(
			"(payment_method = ? OR payment_provider = ?)",
			paymentMethod,
			paymentMethod,
		)
	}
	if err = query.Find(&topUps).Error; err != nil {
		return nil, err
	}

	trendData = make([]*UserPaymentTrendData, 0, len(topUps))
	for _, topUp := range topUps {
		trendData = append(trendData, &UserPaymentTrendData{
			CreatedAt:       topUp.CreateTime,
			CompleteTime:    topUp.CompleteTime,
			Count:           1,
			Amount:          topUp.Amount,
			Money:           topUp.Money,
			Status:          topUp.Status,
			PaymentMethod:   topUp.PaymentMethod,
			PaymentProvider: topUp.PaymentProvider,
		})
	}
	return trendData, nil
}
